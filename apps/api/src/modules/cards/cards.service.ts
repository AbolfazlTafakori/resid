import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import {
  type CreateCardInput,
  ERROR_CODES,
  type UpdateCardInput,
  type UpdateCardSharesInput,
} from '@resid/shared';
import { sealSecret } from '@resid/shared/server';
import { AppConfigService } from '../../common/config/app-config.service';
import { AppProblemException } from '../../common/errors/problem.exception';
import { TenancyService } from '../../common/tenancy/tenancy.service';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { AuditService } from '../audit/audit.service';
import type { CardsQueryInput } from './cards.dto';
import { CardsRepository } from './cards.repository';

function maskPan16(cardNumber: string): string {
  return `${cardNumber.slice(0, 4)}-${cardNumber.slice(4, 6)}**-****-${cardNumber.slice(12, 16)}`;
}

function buildCardUpdatePatch(input: UpdateCardInput, encKey?: string) {
  const masked =
    input.card_number_masked ??
    (input.card_number && typeof input.card_number === 'string' ? maskPan16(input.card_number) : undefined);
  let encryptedPatch: { cardNumberEncrypted?: string | null } = {};
  if (input.card_number === null) {
    encryptedPatch = { cardNumberEncrypted: null };
  } else if (input.card_number && encKey) {
    encryptedPatch = { cardNumberEncrypted: sealSecret(input.card_number, encKey) };
  }
  return {
    // The query builder leaves out columns whose value is undefined.
    bankCode: input.bank_code,
    cardNumberMasked: masked,
    ...encryptedPatch,
    sheba: input.sheba,
    accountNumber: input.account_number,
    ownerName: input.owner_name,
    status: input.status,
  };
}

function mapCard(row: {
  id: string;
  merchantId: string;
  bankCode: string;
  cardNumberMasked: string;
  cardNumberEncrypted?: string | null;
  sheba: string;
  accountNumber?: string | null;
  ownerName: string;
  status: 'active' | 'inactive';
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    merchant_id: row.merchantId,
    bank_code: row.bankCode,
    card_number_masked: row.cardNumberMasked,
    has_full_card: Boolean(row.cardNumberEncrypted),
    sheba: row.sheba,
    account_number: row.accountNumber ?? null,
    owner_name: row.ownerName,
    status: row.status,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

type CardShare = Awaited<ReturnType<CardsRepository['findShares']>>[number];

/** Only names shops the reader belongs to; a shared card never reveals somebody else's shop. */
function describeSharing(
  card: { id: string; merchantId: string },
  viewer: { merchantId: string; allowedMerchantIds: string[] },
  shares: CardShare[],
) {
  return {
    is_shared_in: card.merchantId !== viewer.merchantId,
    shared_with: shares
      .filter((share) => share.cardId === card.id)
      .filter((share) => viewer.allowedMerchantIds.includes(share.merchantId))
      .map((share) => ({ merchant_id: share.merchantId, name: share.merchantName })),
  };
}

@Injectable()
export class CardsService {
  constructor(
    private readonly repo: CardsRepository,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
    @Optional() private readonly config?: AppConfigService,
  ) {}

  async list(admin: AdminAuthContext, merchantId: string, query: CardsQueryInput) {
    await this.assertScope(admin, merchantId);
    const result = await this.repo.findPaginated({
      merchantId,
      status: query.status,
      page: query.page,
      limit: query.limit,
      exportAll: query.export === 'csv',
    });
    const shares = await this.repo.findShares(result.items.map((card) => card.id));
    const viewer = { merchantId, allowedMerchantIds: admin.memberships.map((m) => m.merchantId) };
    return {
      items: result.items.map((card) => ({
        ...mapCard(card),
        // The account number stays with the shop that owns the card.
        ...(card.merchantId === merchantId ? {} : { account_number: null }),
        ...describeSharing(card, viewer, shares),
      })),
      total: result.total,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(
    admin: AdminAuthContext,
    merchantId: string,
    input: CreateCardInput,
    ip: string,
  ) {
    await this.assertScope(admin, merchantId);
    await this.assertAccountIsFree(merchantId, input.bank_code, input.account_number);
    const encKey = this.config?.env.APP_ENCRYPTION_KEY;
    const masked =
      input.card_number_masked ??
      (input.card_number ? maskPan16(input.card_number) : '');
    const encrypted =
      input.card_number && encKey ? sealSecret(input.card_number, encKey) : null;
    const created = await this.repo.create({
      merchantId,
      bankCode: input.bank_code,
      cardNumberMasked: masked,
      cardNumberEncrypted: encrypted,
      sheba: input.sheba,
      accountNumber: input.account_number ?? null,
      ownerName: input.owner_name,
      status: input.status ?? 'active',
    });
    if (!created) {
      throw new Error('Failed to create card');
    }

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'card.create',
      entity: 'card',
      entityId: created.id,
      before: null,
      after: mapCard(created),
      ip,
    });

    return mapCard(created);
  }

  async update(
    admin: AdminAuthContext,
    merchantId: string,
    id: string,
    input: UpdateCardInput,
    ip: string,
  ) {
    await this.assertScope(admin, merchantId);
    const before = await this.repo.findById(merchantId, id);
    if (!before) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Card Not Found',
        detail: 'Card does not exist for this merchant',
      });
    }

    await this.assertAccountIsFree(
      merchantId,
      input.bank_code ?? before.bankCode,
      input.account_number,
    );

    const encKey = this.config?.env.APP_ENCRYPTION_KEY;
    const updated = await this.repo.update(merchantId, id, buildCardUpdatePatch(input, encKey));
    if (!updated) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Card Not Found',
        detail: 'Card does not exist',
      });
    }

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'card.update',
      entity: 'card',
      entityId: id,
      before: mapCard(before),
      after: mapCard(updated),
      ip,
    });

    return mapCard(updated);
  }

  async remove(admin: AdminAuthContext, merchantId: string, id: string, ip: string) {
    await this.assertScope(admin, merchantId);
    const before = await this.repo.findById(merchantId, id);
    if (!before) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Card Not Found',
        detail: 'Card does not exist',
      });
    }
    const deleted = await this.repo.softDelete(merchantId, id);

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'card.delete',
      entity: 'card',
      entityId: id,
      before: mapCard(before),
      after: deleted ? mapCard(deleted) : null,
      ip,
    });

    return { ok: true };
  }

  /** Lets other shops take payments on the card. The caller must manage every shop involved. */
  async updateShares(
    admin: AdminAuthContext,
    merchantId: string,
    id: string,
    input: UpdateCardSharesInput,
    ip: string,
  ) {
    await this.assertScope(admin, merchantId);
    const card = await this.repo.findById(merchantId, id);
    if (!card) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Card Not Found',
        detail: 'Card does not exist for this merchant',
      });
    }
    const manageable = admin.memberships
      .filter((m) => m.role !== 'support' && m.merchantId !== merchantId)
      .map((m) => m.merchantId);
    const targets = [...new Set(input.merchant_ids)].filter((target) => target !== merchantId);
    if (targets.some((target) => !manageable.includes(target))) {
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
        title: 'Forbidden',
        detail: 'A card can only be shared with shops you manage',
      });
    }

    const before = await this.repo.findShares([id]);
    await this.repo.replaceShares(id, targets, manageable);
    const after = await this.repo.findShares([id]);
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'card.share',
      entity: 'card',
      entityId: id,
      before: { shared_with: before.map((share) => share.merchantId) },
      after: { shared_with: after.map((share) => share.merchantId) },
      ip,
    });
    const viewer = { merchantId, allowedMerchantIds: admin.memberships.map((m) => m.merchantId) };
    return { ...mapCard(card), ...describeSharing(card, viewer, after) };
  }

  /**
   * One account registered separately in two shops could hand out the same amount twice, and one
   * deposit would then confirm an order in each of them. Such an account has to be shared instead.
   */
  private async assertAccountIsFree(
    merchantId: string,
    bankCode: string,
    accountNumber: string | null | undefined,
  ): Promise<void> {
    if (!accountNumber) return;
    const params = { merchantId, bankCode, accountNumber };
    if (await this.repo.isAccountRegisteredElsewhere(params)) {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.ACCOUNT_IN_OTHER_SHOP,
        title: 'Account Registered In Another Shop',
        detail: 'This bank account belongs to another shop; share that card instead',
      });
    }
  }

  private async assertScope(admin: AdminAuthContext, merchantId: string): Promise<void> {
    await this.tenancy.resolveMerchantScope(
      merchantId,
      admin.memberships.map((m) => m.merchantId),
    );
  }
}
