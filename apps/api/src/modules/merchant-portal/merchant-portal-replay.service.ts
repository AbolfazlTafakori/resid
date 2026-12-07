import { HttpStatus, Injectable } from '@nestjs/common';
import { events, orders, webhookDeliveries } from '@resid/db';
import { ERROR_CODES } from '@resid/shared';
import { and, desc, eq } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';
import { AppProblemException } from '../../common/errors/problem.exception';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { WebhookEndpointsService } from '../webhooks/webhook-endpoints.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { buildMerchantScopedAdminContext } from './merchant-portal.service';

@Injectable()
export class MerchantPortalReplayService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly webhooksService: WebhooksService,
    private readonly endpointsService: WebhookEndpointsService,
  ) {}

  async replayOrderWebhook(
    admin: AdminAuthContext,
    merchantId: string,
    orderId: string,
    ip: string,
  ) {
    const orderRows = await this.drizzle.db
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.merchantId, merchantId)))
      .limit(1);
    if (orderRows.length === 0) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.ORDER_NOT_FOUND,
        title: 'Order Not Found',
        detail: 'Order does not exist for this merchant',
      });
    }

    const outboxRows = await this.drizzle.db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.merchantId, merchantId), eq(events.orderId, orderId)))
      .orderBy(desc(events.createdAt))
      .limit(1);
    if (outboxRows[0]) {
      return this.endpointsService.replayEvent({
        eventId: outboxRows[0].id,
        allowedMerchantIds: [merchantId],
        actorUserId: admin.userId,
        ip,
      });
    }

    const delRows = await this.drizzle.db
      .select({ id: webhookDeliveries.id })
      .from(webhookDeliveries)
      .where(and(eq(webhookDeliveries.merchantId, merchantId), eq(webhookDeliveries.orderId, orderId)))
      .orderBy(desc(webhookDeliveries.createdAt))
      .limit(1);
    if (!delRows[0]) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'No Webhook Found',
        detail: 'No webhook delivery or event exists for this order yet',
      });
    }
    return this.webhooksService.replay(
      buildMerchantScopedAdminContext(admin, merchantId),
      delRows[0].id,
      ip,
    );
  }
}
