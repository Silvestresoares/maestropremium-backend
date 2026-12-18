import puppeteer, { Browser } from 'puppeteer';
import chromium from '@sparticuz/chromium';

const MAX_CONCURRENT_BROWSERS = Math.max(
  1,
  Number(process.env.MAX_CONCURRENT_BROWSERS || 2)
);

let activeCount = 0;
const waitQueue: Array<() => void> = [];

async function acquireBrowserSlot(): Promise<void> {
  if (activeCount < MAX_CONCURRENT_BROWSERS) {
    activeCount += 1;
    return;
  }

  await new Promise<void>((resolve) => {
    waitQueue.push(() => {
      activeCount += 1;
      resolve();
    });
  });
}

function releaseBrowserSlot(): void {
  activeCount = Math.max(0, activeCount - 1);
  const next = waitQueue.shift();
  if (next) {
    next();
  }
}

async function launchBrowser(extraArgs: string[] = []): Promise<Browser> {
  const baseArgs = [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--font-render-hinting=none',
    ...extraArgs,
  ];

  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    return puppeteer.launch({
      executablePath: process.env.PUPPETEER_EXECUTABLE_PATH,
      headless: true,
      args: baseArgs,
    });
  }

  if (process.env.NODE_ENV === 'production' || process.env.RENDER) {
    chromium.setGraphicsMode = false;
    const puppeteerCore = require('puppeteer-core');
    return puppeteerCore.launch({
      executablePath: await chromium.executablePath(),
      headless: true,
      args: [...chromium.args, ...baseArgs],
    });
  }

  return puppeteer.launch({
    headless: true,
    args: baseArgs,
  });
}

/**
 * Executa uma tarefa com Chromium headless limitado por fila (máximo de 2 instâncias simultâneas por padrão),
 * protegendo containers com RAM limitada contra picos de concorrência.
 */
export async function runWithBrowser<T>(
  task: (browser: Browser) => Promise<T>,
  options?: { extraArgs?: string[] }
): Promise<T> {
  await acquireBrowserSlot();
  let browser: Browser | null = null;

  try {
    browser = await launchBrowser(options?.extraArgs);
    return await task(browser);
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    releaseBrowserSlot();
  }
}
