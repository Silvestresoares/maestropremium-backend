import nodemailer from 'nodemailer';

interface SendMailData {
  to: string;
  subject: string;
  body: string;
  fromName?: string;
}

class MailProvider {
  private transporter: nodemailer.Transporter;

  constructor() {
    this.transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }

  async sendMail({ to, subject, body, fromName }: SendMailData): Promise<void> {
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
      throw new Error('Configuração SMTP ausente (SMTP_USER / SMTP_PASS).');
    }

    try {
      await this.transporter.sendMail({
        from: `"${fromName || 'Tom & Ordem'}" <${process.env.SMTP_USER}>`,
        to,
        subject,
        html: body,
      });
      console.log(`✉️ E-mail enviado com sucesso para ${to}`);
    } catch (error) {
      console.error('❌ Erro ao enviar e-mail:', error);
      throw new Error('Falha ao enviar e-mail de recuperação.');
    }
  }
}

export const mailProvider = new MailProvider();
