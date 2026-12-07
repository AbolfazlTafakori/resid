import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { bigIntRialToSafeNumber, ERROR_CODES, normalizeDigits } from '@resid/shared';
import { AppConfigService } from '../../common/config/app-config.service';
import { AppProblemException } from '../../common/errors/problem.exception';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { AuditService } from '../audit/audit.service';
import { IngestService } from '../ingest/ingest.service';
import { PaymentLinksRepository } from './payment-links.repository';
import { PaymentLinksService } from './payment-links.service';

function buildSimulatedSmsText(bankCode: string, totalRial: number, cardLast4: string) {
  const formatted = totalRial.toLocaleString('en-US');
  if (bankCode === 'mellat') {
    return {
      sender: 'BankMellat',
      body: `بانک ملت\nواريز به حساب کارت *${cardLast4}\nمبلغ: ${formatted} ريال`,
    };
  }
  if (bankCode === 'tejarat') {
    return {
      sender: 'TejaratBank',
      body: `بانک تجارت\nواريز به کارت *${cardLast4}\nمبلغ ${formatted} ريال`,
    };
  }
  return {
    sender: 'BankMelli',
    body: `بانک ملی ایران\nواریز به کارت ****${cardLast4}\nمبلغ: ${formatted} ریال`,
  };
}

@Injectable()
export class PaymentLinksAdminService {
  constructor(
    private readonly repo: PaymentLinksRepository,
    private readonly ingestService: IngestService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
    private readonly paymentLinksService: PaymentLinksService,
  ) {}

  async cancelAdminLink(admin: AdminAuthContext, publicId: string, ip: string) {
    const allowedMerchantIds = admin.memberships.map((m) => m.merchantId);
    const row = await this.repo.findByPublicIdScoped(publicId, allowedMerchantIds);
    if (!row) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.PAYMENT_LINK_NOT_FOUND,
        title: 'Payment Link Not Found',
        detail: 'Payment link does not exist',
      });
    }
    const res = await this.paymentLinksService.cancelMerchantLink(
      {
        merchantId: row.link.merchantId,
        apiKeyId: 'admin',
        keyId: 'admin',
        scopes: ['orders:write'],
        settings: {},
      },
      publicId,
    );
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: row.link.merchantId,
      action: 'payment_link.cancel',
      entity: 'payment_link',
      entityId: publicId,
      before: { status: row.link.status },
      after: { status: 'cancelled' },
      ip,
    });
    return res;
  }

  private async resolveSimulationTarget(admin: AdminAuthContext, publicId: string) {
    if (!this.config.env.ALLOW_SIMULATE_PAYMENT) {
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.SIMULATE_PAYMENT_DISABLED,
        title: 'Simulation Disabled',
        detail: 'Set ALLOW_SIMULATE_PAYMENT=true to enable simulated payment injection',
      });
    }

    const row = await this.repo.findByPublicIdScoped(
      publicId,
      admin.memberships.map((m) => m.merchantId),
    );
    if (!row) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.PAYMENT_LINK_NOT_FOUND,
        title: 'Payment Link Not Found',
        detail: 'Payment link does not exist',
      });
    }
    if (row.link.status !== 'pending') {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.PAYMENT_LINK_NOT_PENDING,
        title: 'Payment Link Not Pending',
        detail: `Cannot simulate payment for link in status "${row.link.status}"`,
      });
    }

    const active = await this.repo.findActiveDeviceForCard(row.link.merchantId, row.link.cardId);
    if (!active) {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.DEVICE_NOT_PAIRED,
        title: 'No Active Device',
        detail: 'Merchant must have an active relay device to run SMS ingestion simulation',
      });
    }
    return { row, active };
  }

  async simulatePayment(admin: AdminAuthContext, publicId: string, ip: string) {
    const { row, active } = await this.resolveSimulationTarget(admin, publicId);
    const cardLast4 = normalizeDigits(row.cardMasked).replace(/\D/g, '').slice(-4) || '1234';
    const totalRial = bigIntRialToSafeNumber(row.link.totalAmountRial);
    const sms = buildSimulatedSmsText(row.bankCode, totalRial, cardLast4);
    const nonceSuffix = crypto.randomBytes(3).toString('hex');

    const ingestResult = await this.ingestService.ingestMessage(
      {
        deviceId: active.device.id,
        deviceUuid: active.device.deviceUuid ?? active.device.id,
        merchantId: active.merchant.id,
        cardId: active.card.id,
        cardBankCode: active.card.bankCode,
        cardLast4,
        settings: active.merchant.settings,
      },
      {
        source: 'sms',
        sender: sms.sender,
        package_name: null,
        body: `${sms.body}\nکد رهگیری شبیه سازی: SIM-${nonceSuffix}`,
        bank_ts: new Date().toISOString(),
      },
    );

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: row.link.merchantId,
      action: 'payment_link.simulate',
      entity: 'payment_link',
      entityId: publicId,
      before: { status: row.link.status },
      after: { ingest: ingestResult, sender: sms.sender },
      ip,
    });

    return { ok: true, payment_link_id: publicId, ingest: ingestResult };
  }
}
