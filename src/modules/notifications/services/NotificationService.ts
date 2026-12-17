import { webpush } from '../../../config/webpush';
import { PushSubscriptionsRepository } from '../repositories/PushSubscriptionsRepository';
import { UsersRepository } from '../../users/repositories/UsersRepository';
import { automationDispatcher } from '../../integrations/services/AutomationDispatcher';

export type NotificationChannel = 'push' | 'whatsapp';

export interface NotificationPayload {
  title: string;
  body: string;
  url?: string;
  channels?: NotificationChannel[];
  organization_id?: string;
}

export class NotificationService {
  private async sendWebPushBatch(
    repository: PushSubscriptionsRepository,
    subscriptions: Array<{ endpoint: string; p256dh: string; auth: string }>,
    payload: { title: string; body: string; url?: string }
  ) {
    if (subscriptions.length === 0) return;

    const stringifiedPayload = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url,
    });

    const sendPromises = subscriptions.map(async (sub) => {
      const pushSubscription = {
        endpoint: sub.endpoint,
        keys: {
          p256dh: sub.p256dh,
          auth: sub.auth,
        },
      };

      try {
        await webpush.sendNotification(pushSubscription, stringifiedPayload);
      } catch (error: any) {
        // Status 410 Gone ou 404 Not Found indica que a inscrição expirou ou o usuário revogou o acesso.
        if (error.statusCode === 410 || error.statusCode === 404) {
          await repository.deleteByEndpoint(sub.endpoint);
        } else {
          console.error('Erro ao enviar notificação push:', error);
        }
      }
    });

    await Promise.allSettled(sendPromises);
  }

  /**
   * Envia uma notificação para todos os membros de uma organização (Push e/ou WhatsApp via n8n).
   */
  async sendToOrganization(organization_id: string, payload: NotificationPayload) {
    if (!organization_id) return;

    const channels = payload.channels || ['push'];

    try {
      if (channels.includes('push')) {
        const repository = new PushSubscriptionsRepository();
        const subscriptions = await repository.findByOrganization(organization_id);
        await this.sendWebPushBatch(repository, subscriptions, payload);
      }

      if (channels.includes('whatsapp')) {
        const usersRepository = new UsersRepository();
        const members = await usersRepository.findAll(organization_id);
        const recipients = members
          .filter((m) => Boolean(m.phone))
          .map((m) => ({
            user_id: m.id,
            user_name: m.name,
            user_phone: m.phone,
          }));

        if (recipients.length > 0) {
          await automationDispatcher.dispatch({
            event: 'notification.sent',
            organization_id,
            data: {
              scope: 'organization',
              title: payload.title,
              body: payload.body,
              url: payload.url || null,
              recipients,
            },
          });
        }
      }
    } catch (error) {
      console.error('Erro no NotificationService:', error);
    }
  }

  /**
   * Envia uma notificação apenas para um usuário específico (Push e/ou WhatsApp via n8n).
   */
  async sendToUser(user_id: string, payload: NotificationPayload) {
    if (!user_id) return;

    const channels = payload.channels || ['push'];

    try {
      if (channels.includes('push')) {
        const repository = new PushSubscriptionsRepository();
        const subscriptions = await repository.findByUser(user_id);
        await this.sendWebPushBatch(repository, subscriptions, payload);
      }

      if (channels.includes('whatsapp')) {
        const usersRepository = new UsersRepository();
        const user = await usersRepository.findById(user_id);
        if (user?.phone) {
          await automationDispatcher.dispatch({
            event: 'notification.sent',
            organization_id: payload.organization_id || null,
            data: {
              scope: 'user',
              title: payload.title,
              body: payload.body,
              url: payload.url || null,
              recipients: [
                {
                  user_id: user.id,
                  user_name: user.name,
                  user_phone: user.phone,
                },
              ],
            },
          });
        }
      }
    } catch (error) {
      console.error('Erro no NotificationService:', error);
    }
  }
}
