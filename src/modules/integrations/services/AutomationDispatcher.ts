import axios from 'axios';
import { pool } from '../../../config/database';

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

const EVENT_SETTING_MAP: Partial<Record<AutomationEventType, string>> = {
  'schedule.created': 'schedule_created',
  'event.team_added': 'event_team_added',
  'setlist.updated': 'setlist_updated',
  'user.invited': 'user_invited',
};

/**
 * Despacha eventos de domínio do Maestro Cifras para webhooks do n8n de forma fail-safe,
 * enriquecendo automaticamente com a instância Evolution e preferências da organização.
 */
export class AutomationDispatcher {
  async dispatch<T = Record<string, unknown>>(
    payload: AutomationEventPayload<T>
  ): Promise<DispatchResult> {
    let orgWebhookUrl: string | null = null;
    let orgEvolutionInstance: string | null = null;

    if (payload.organization_id) {
      try {
        const res = await pool.query(
          'SELECT evolution_instance, n8n_webhook_url, whatsapp_settings FROM organizations WHERE id = $1 LIMIT 1;',
          [payload.organization_id]
        );
        const org = res.rows[0];
        if (org) {
          orgWebhookUrl = org.n8n_webhook_url || null;
          orgEvolutionInstance = org.evolution_instance || null;

          const settingKey = EVENT_SETTING_MAP[payload.event];
          if (settingKey && org.whatsapp_settings && org.whatsapp_settings[settingKey] === false) {
            return { dispatched: false, reason: 'disabled_by_org_settings' };
          }
        }
      } catch {
        // Falha ao consultar preferências não deve impedir o disparo padrão
      }
    }

    const targetUrl = payload.webhookUrl || orgWebhookUrl || process.env.N8N_WEBHOOK_URL;

    if (!targetUrl) {
      return { dispatched: false, reason: 'missing_webhook_url' };
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (process.env.N8N_WEBHOOK_SECRET) {
      headers['x-maestro-secret'] = process.env.N8N_WEBHOOK_SECRET;
    }

    const enrichedData =
      orgEvolutionInstance &&
      payload.data &&
      typeof payload.data === 'object' &&
      !('evolution_instance' in (payload.data as Record<string, unknown>))
        ? { ...(payload.data as Record<string, unknown>), evolution_instance: orgEvolutionInstance }
        : payload.data;

    try {
      const response = await axios.post(
        targetUrl,
        {
          event: payload.event,
          organization_id: payload.organization_id || null,
          timestamp: new Date().toISOString(),
          data: enrichedData,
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
