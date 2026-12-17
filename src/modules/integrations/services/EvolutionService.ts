import axios from 'axios';
import { normalizePhone } from '../../../shared/utils/phone';

export interface EvolutionConfig {
  baseUrl?: string;
  apiKey?: string;
  instance?: string;
}

/**
 * Cliente HTTP para comunicação direta com a Evolution API (status, texto e documentos).
 */
export class EvolutionService {
  private getConfig(override?: EvolutionConfig) {
    const baseUrl = (override?.baseUrl || process.env.EVOLUTION_API_URL || '').replace(/\/+$/, '');
    const apiKey = override?.apiKey || process.env.EVOLUTION_API_KEY || '';
    const instance = override?.instance || process.env.EVOLUTION_DEFAULT_INSTANCE || '';

    return { baseUrl, apiKey, instance };
  }

  isConfigured(override?: EvolutionConfig): boolean {
    const { baseUrl, apiKey, instance } = this.getConfig(override);
    return Boolean(baseUrl && apiKey && instance);
  }

  async getConnectionState(override?: EvolutionConfig) {
    const { baseUrl, apiKey, instance } = this.getConfig(override);
    if (!baseUrl || !apiKey || !instance) {
      return { configured: false, state: 'unconfigured' };
    }

    try {
      const response = await axios.get(
        `${baseUrl}/instance/connectionState/${encodeURIComponent(instance)}`,
        {
          headers: { apikey: apiKey },
          timeout: 5000,
        }
      );

      return {
        configured: true,
        instance,
        data: response.data,
      };
    } catch (error: unknown) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return {
          configured: true,
          instance,
          state: 'not_found',
        };
      }
      throw error;
    }
  }

  async connectInstance(override?: EvolutionConfig) {
    const { baseUrl, apiKey, instance } = this.getConfig(override);
    if (!baseUrl || !apiKey || !instance) {
      return { configured: false, state: 'unconfigured' };
    }

    const headers = { apikey: apiKey, 'Content-Type': 'application/json' };

    try {
      const connectRes = await axios.get(
        `${baseUrl}/instance/connect/${encodeURIComponent(instance)}`,
        { headers: { apikey: apiKey }, timeout: 10000 }
      );
      return {
        configured: true,
        instance,
        base64: connectRes.data?.base64 || null,
        code: connectRes.data?.code || null,
        pairingCode: connectRes.data?.pairingCode || null,
        data: connectRes.data,
      };
    } catch (error: unknown) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        const createRes = await axios.post(
          `${baseUrl}/instance/create`,
          {
            instanceName: instance,
            qrcode: true,
            integration: 'WHATSAPP-BAILEYS',
          },
          { headers, timeout: 15000 }
        );
        return {
          configured: true,
          instance,
          base64: createRes.data?.qrcode?.base64 || null,
          code: createRes.data?.qrcode?.code || null,
          pairingCode: createRes.data?.qrcode?.pairingCode || null,
          data: createRes.data,
        };
      }
      throw error;
    }
  }

  async sendText(to: string, text: string, override?: EvolutionConfig) {
    const { baseUrl, apiKey, instance } = this.getConfig(override);
    const number = normalizePhone(to);

    if (!baseUrl || !apiKey || !instance || !number) {
      return { sent: false, reason: 'missing_config_or_number' };
    }

    const response = await axios.post(
      `${baseUrl}/message/sendText/${encodeURIComponent(instance)}`,
      { number, text },
      {
        headers: { apikey: apiKey, 'Content-Type': 'application/json' },
        timeout: 8000,
      }
    );

    return { sent: true, data: response.data };
  }

  async sendMediaBase64(
    to: string,
    fileName: string,
    base64: string,
    caption?: string,
    override?: EvolutionConfig
  ) {
    const { baseUrl, apiKey, instance } = this.getConfig(override);
    const number = normalizePhone(to);

    if (!baseUrl || !apiKey || !instance || !number) {
      return { sent: false, reason: 'missing_config_or_number' };
    }

    const response = await axios.post(
      `${baseUrl}/message/sendMedia/${encodeURIComponent(instance)}`,
      {
        number,
        mediatype: 'document',
        mimetype: 'application/pdf',
        caption: caption || '',
        media: base64,
        fileName,
      },
      {
        headers: { apikey: apiKey, 'Content-Type': 'application/json' },
        timeout: 15000,
      }
    );

    return { sent: true, data: response.data };
  }
}

export const evolutionService = new EvolutionService();
