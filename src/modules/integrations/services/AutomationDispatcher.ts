import axios from 'axios';

export type AutomationEventType =
  | 'schedule.created'
  | 'schedule.responded'
  | 'event.team_added'
  | 'setlist.updated'
  | 'user.invited'
  | 'user.password_reset'
  | 'tenant.registered'
  | 'notification.sent'
  | 'billing.payment_confirmed'
  | 'billing.payment_overdue'
  | 'integration.test';

export interface AutomationEventPayload<T = Record<string, unknown>> {
  event: AutomationEventType;
  organization_id?: string | null;
  data: T;
  webhookUrl?: string | null;
}

export interface DispatchResult {
  dispatched: boolean;
  reason?: string;
  error?: string;
  statusCode?: number;
}

/**
 * Despacha eventos de domínio do Maestro Cifras para webhooks do n8n de forma fail-safe.
 */
export class AutomationDispatcher {
  async dispatch<T = Record<string, unknown>>(
    payload: AutomationEventPayload<T>
  ): Promise<DispatchResult> {
    const targetUrl = payload.webhookUrl || process.env.N8N_WEBHOOK_URL;

    if (!targetUrl) {
      return { dispatched: false, reason: 'missing_webhook_url' };
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (process.env.N8N_WEBHOOK_SECRET) {
      headers['x-maestro-secret'] = process.env.N8N_WEBHOOK_SECRET;
    }

    try {
      const response = await axios.post(
        targetUrl,
        {
          event: payload.event,
          organization_id: payload.organization_id || null,
          timestamp: new Date().toISOString(),
          data: payload.data,
        },
        {
          headers,
          timeout: 5000,
        }
      );

      return {
        dispatched: true,
        statusCode: response.status,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      console.error(`[AutomationDispatcher] Falha ao disparar evento ${payload.event}:`, message);
      return {
        dispatched: false,
        error: message,
      };
    }
  }
}

export const automationDispatcher = new AutomationDispatcher();
