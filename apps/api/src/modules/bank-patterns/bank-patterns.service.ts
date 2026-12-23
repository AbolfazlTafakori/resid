import { HttpStatus, Injectable, type OnModuleInit } from '@nestjs/common';
import { BANK_CATALOG } from '@resid/db';
import {
  type CreateBankPackageInput,
  type CreateBankPatternInput,
  type CreateBankSenderInput,
  ERROR_CODES,
  normalizeBankText,
  type TestBankPatternInput,
  type UpdateBankPackageInput,
  type UpdateBankPatternInput,
} from '@resid/shared';
import { AppProblemException } from '../../common/errors/problem.exception';
import { RedisService } from '../../common/redis/redis.service';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { AuditService } from '../audit/audit.service';
import type { BankPatternsQueryInput } from './bank-patterns.dto';
import { BankPatternsRepository } from './bank-patterns.repository';
import {
  type BankPatternCandidate,
  type BankSenderEntry,
  extractReversalDetails,
  parseBankMessage,
  type ParseResult,
  parseSinglePattern,
  validatePatternSafety,
} from './bank-parser';
import { canonicalSender } from '../ingest/sender-identity';

const RELOAD_CHANNEL = 'resid:patterns:reload';

@Injectable()
export class BankPatternsService implements OnModuleInit {
  private cachedPatterns: BankPatternCandidate[] = [];
  private cachedSenders: BankSenderEntry[] = [];
  private lastLoadedAt = 0;

  constructor(
    private readonly repo: BankPatternsRepository,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
  ) {}

  async onModuleInit(): Promise<void> {
    // Cache loads lazily on first parse or explicit reload so OpenAPI export requires no live DB.
  }

  async reloadCache(): Promise<{ patternCount: number; senderCount: number }> {
    const { patterns, senders } = await this.repo.findAllActive();
    this.cachedPatterns = patterns.map((p) => ({
      id: p.id,
      bankCode: p.bankCode,
      priority: p.priority,
      regex: p.regex,
      fields: p.fields,
      version: p.version,
    }));
    this.cachedSenders = senders.map((s) => ({
      bankCode: s.bankCode,
      sender: s.sender,
    }));
    this.lastLoadedAt = Date.now();
    return {
      patternCount: this.cachedPatterns.length,
      senderCount: this.cachedSenders.length,
    };
  }

  /** Reads the cache that `parseInbound`/`parseReversal` just refreshed. */
  isRegisteredSender(sender: string): boolean {
    const wanted = canonicalSender(sender);
    return this.cachedSenders.some((entry) => canonicalSender(entry.sender) === wanted);
  }

  async parseInbound(params: {
    body: string;
    sender?: string;
    packageName?: string | null;
    preferredBankCode?: string;
    forceReload?: boolean;
  }): Promise<ParseResult> {
    if (params.forceReload || Date.now() - this.lastLoadedAt > 30_000 || this.cachedPatterns.length === 0) {
      await this.reloadCache();
    }
    return parseBankMessage({
      body: params.body,
      sender: params.sender,
      ...(params.packageName ? { packageName: params.packageName } : {}),
      preferredBankCode: params.preferredBankCode,
      patterns: this.cachedPatterns,
      senders: this.cachedSenders,
    });
  }

  /**
   * Extracts the amount/card of a reversal or failed-deposit message so the ingest layer can link
   * it back to an already-paid order and flag the clawback.
   */
  async parseReversal(params: {
    body: string;
    sender?: string;
    packageName?: string | null;
    preferredBankCode?: string;
    forceReload?: boolean;
  }): Promise<{ ok: true; amountRial: number; cardLast4?: string; bankCode: string } | { ok: false }> {
    if (
      params.forceReload ||
      Date.now() - this.lastLoadedAt > 30_000 ||
      this.cachedPatterns.length === 0
    ) {
      await this.reloadCache();
    }
    return extractReversalDetails({
      body: params.body,
      sender: params.sender,
      ...(params.packageName ? { packageName: params.packageName } : {}),
      preferredBankCode: params.preferredBankCode,
      patterns: this.cachedPatterns,
      senders: this.cachedSenders,
    });
  }

  detectBankHintFromBody(body: string): { bank_code: string; bank_name_fa: string } | null {
    const normalized = normalizeBankText(body).toLowerCase();
    // Prioritize exact full catalog name matches, distinguishing blubank/saman cleanly
    const priorityOrder = [...BANK_CATALOG].sort(
      (a, b) => b.bankNameFa.length - a.bankNameFa.length,
    );
    for (const entry of priorityOrder) {
      if (normalized.includes(normalizeBankText(entry.bankNameFa).toLowerCase())) {
        return { bank_code: entry.bankCode, bank_name_fa: entry.bankNameFa };
      }
    }
    const shortHints: Array<[string, string]> = [
      ['بلو', 'blubank'],
      ['دیجی پی', 'digipay'],
      ['ملی', 'melli'],
      ['ملت', 'mellat'],
      ['تجارت', 'tejarat'],
      ['سامان', 'saman'],
      ['پاسارگاد', 'pasargad'],
      ['سپه', 'sepah'],
      ['شهر', 'shahr'],
      ['آینده', 'ayandeh'],
      ['سینا', 'sina'],
      ['رسالت', 'resalat'],
      ['اقتصاد نوین', 'enbank'],
      ['کارآفرین', 'karafarin'],
      ['کوثر', 'kosar'],
      ['ایران زمین', 'iranzamin'],
      ['گردشگری', 'gardeshgari'],
      ['ملل', 'melal'],
      ['خاورمیانه', 'khavarmianeh'],
      ['صادرات', 'saderat'],
      ['پارسیان', 'parsian'],
      ['مسکن', 'maskan'],
    ];
    for (const [kw, code] of shortHints) {
      if (normalized.includes(kw)) {
        const entry = BANK_CATALOG.find((b) => b.bankCode === code);
        if (entry) {
          return { bank_code: entry.bankCode, bank_name_fa: entry.bankNameFa };
        }
      }
    }
    return null;
  }

  getBankCatalogSummary() {
    return BANK_CATALOG.map((b) => ({
      bank_code: b.bankCode,
      bank_name_fa: b.bankNameFa,
    }));
  }

  async findPatternsForBank(bankCode?: string) {
    const rows = bankCode
      ? await this.repo.findByBankCode(bankCode)
      : (await this.repo.findAllActive()).patterns;
    return rows.map((p) => ({
      id: p.id,
      bank_code: p.bankCode,
      priority: p.priority,
      regex: p.regex,
      active: p.active,
      version: p.version,
      verified_samples_count: p.verifiedSamples.length,
    }));
  }

  async list(query: BankPatternsQueryInput) {
    const result = await this.repo.findPaginated({
      bankCode: query.bank_code,
      active: query.active,
      page: query.page,
      limit: query.limit,
      exportAll: query.export === 'csv',
    });
    return {
      items: result.items.map((p) => ({
        id: p.id,
        bank_code: p.bankCode,
        priority: p.priority,
        regex: p.regex,
        fields: p.fields,
        active: p.active,
        version: p.version,
        verified_samples: p.verifiedSamples,
        created_by: p.createdBy,
        created_at: p.createdAt.toISOString(),
        updated_at: p.updatedAt.toISOString(),
      })),
      total: result.total,
      page: query.page,
      limit: query.limit,
    };
  }

  async addVerifiedSample(
    admin: AdminAuthContext,
    patternId: string,
    sampleText: string,
    ip: string,
  ) {
    const before = await this.repo.findById(patternId);
    if (!before) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Pattern Not Found',
        detail: 'Bank pattern does not exist',
      });
    }
    const updated = await this.repo.addVerifiedSample(patternId, sampleText);
    const row = updated ?? before;
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: null,
      action: 'bank_pattern.add_sample',
      entity: 'bank_pattern',
      entityId: patternId,
      before: { verified_samples_count: before.verifiedSamples.length },
      after: { verified_samples_count: row.verifiedSamples.length },
      ip,
    });
    return {
      id: row.id,
      bank_code: row.bankCode,
      verified_samples: row.verifiedSamples,
      verified_samples_count: row.verifiedSamples.length,
    };
  }

  async create(admin: AdminAuthContext, input: CreateBankPatternInput, ip: string) {
    this.assertValidRegex(input.regex);
    const created = await this.repo.create({
      bankCode: input.bank_code,
      priority: input.priority,
      regex: input.regex,
      fields: input.fields,
      active: input.active,
      createdBy: admin.userId,
    });
    if (!created) {
      throw new Error('Failed to create bank pattern');
    }

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: null,
      action: 'bank_pattern.create',
      entity: 'bank_pattern',
      entityId: created.id,
      before: null,
      after: {
        bank_code: created.bankCode,
        priority: created.priority,
        version: created.version,
      },
      ip,
    });

    await this.triggerHotReload();
    return created;
  }

  private async requireExistingPattern(id: string) {
    const before = await this.repo.findById(id);
    if (!before) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Pattern Not Found',
        detail: 'Bank pattern does not exist',
      });
    }
    return before;
  }

  async update(
    admin: AdminAuthContext,
    id: string,
    input: UpdateBankPatternInput,
    ip: string,
  ) {
    const before = await this.requireExistingPattern(id);
    if (input.regex !== undefined) {
      this.assertValidRegex(input.regex);
    }

    const updated = await this.repo.update(id, {
      ...(input.bank_code !== undefined ? { bankCode: input.bank_code } : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      ...(input.regex !== undefined ? { regex: input.regex } : {}),
      ...(input.fields !== undefined ? { fields: input.fields } : {}),
      ...(input.active !== undefined ? { active: input.active } : {}),
      version: before.version + 1,
    });

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: null,
      action: 'bank_pattern.update',
      entity: 'bank_pattern',
      entityId: id,
      before: { regex: before.regex, priority: before.priority, active: before.active, version: before.version },
      after: updated
        ? { regex: updated.regex, priority: updated.priority, active: updated.active, version: updated.version }
        : null,
      ip,
    });

    await this.triggerHotReload();
    return updated;
  }

  async remove(admin: AdminAuthContext, id: string, ip: string) {
    const before = await this.requireExistingPattern(id);
    await this.repo.remove(id);

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: null,
      action: 'bank_pattern.delete',
      entity: 'bank_pattern',
      entityId: id,
      before: { bank_code: before.bankCode, regex: before.regex },
      after: null,
      ip,
    });

    await this.triggerHotReload();
    return { ok: true };
  }

  testPattern(input: TestBankPatternInput) {
    this.assertValidRegex(input.regex);
    const normalizedBody = normalizeBankText(input.sample_text);
    const result = parseSinglePattern({
      pattern: {
        id: '00000000-0000-0000-0000-000000000000',
        bankCode: input.bank_code ?? 'test',
        priority: 1,
        regex: input.regex,
        fields: input.fields,
        version: 1,
      },
      normalizedBody,
    });
    return {
      matched: result.ok,
      normalized_text: normalizedBody,
      ...(result.ok ? { parsed: result.parsed } : { failure_reason: result.reason }),
    };
  }

  async listSenders() {
    const rows = await this.repo.listSenders();
    return {
      items: rows.map((r) => ({
        bank_code: r.bankCode,
        sender: r.sender,
        created_at: r.createdAt.toISOString(),
      })),
    };
  }

  async addSender(admin: AdminAuthContext, input: CreateBankSenderInput, ip: string) {
    const res = await this.repo.upsertSender(input.bank_code, input.sender);
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: null,
      action: 'bank_sender.create',
      entity: 'bank_sender',
      entityId: `${input.bank_code}:${input.sender}`,
      before: null,
      after: res,
      ip,
    });
    await this.triggerHotReload();
    return res;
  }

  async deleteSender(admin: AdminAuthContext, bankCode: string, sender: string, ip: string) {
    await this.repo.deleteSender(bankCode, sender);
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: null,
      action: 'bank_sender.delete',
      entity: 'bank_sender',
      entityId: `${bankCode}:${sender}`,
      before: { bank_code: bankCode, sender },
      after: null,
      ip,
    });
    await this.triggerHotReload();
    return { ok: true };
  }

  async listPackages() {
    const rows = await this.repo.listPackages();
    return {
      items: rows.map((p) => ({
        id: p.id,
        bank_code: p.bankCode,
        package_name: p.packageName,
        app_name_fa: p.appNameFa,
        verified: p.verified,
        active: p.active,
        created_at: p.createdAt.toISOString(),
        updated_at: p.updatedAt.toISOString(),
      })),
    };
  }

  private serializePackage(row: NonNullable<Awaited<ReturnType<BankPatternsRepository['findPackageById']>>>) {
    return {
      id: row.id,
      bank_code: row.bankCode,
      package_name: row.packageName,
      app_name_fa: row.appNameFa,
      verified: row.verified,
      active: row.active,
    };
  }

  private async requireExistingPackage(id: string) {
    const existing = await this.repo.findPackageById(id);
    if (!existing) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Package Not Found',
        detail: 'Bank package entry does not exist',
      });
    }
    return existing;
  }

  async upsertPackage(admin: AdminAuthContext, input: CreateBankPackageInput, ip: string) {
    const row = await this.repo.upsertPackage({
      bankCode: input.bank_code,
      packageName: input.package_name,
      appNameFa: input.app_name_fa,
      verified: input.verified,
      active: input.active,
    });
    if (!row) {
      throw new Error('Failed to save bank package');
    }
    const serialized = this.serializePackage(row);
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: null,
      action: 'bank_package.upsert',
      entity: 'bank_package',
      entityId: row.id,
      before: null,
      after: serialized,
      ip,
    });
    return serialized;
  }

  async updatePackage(
    admin: AdminAuthContext,
    id: string,
    input: UpdateBankPackageInput,
    ip: string,
  ) {
    const before = await this.requireExistingPackage(id);
    const updated = await this.repo.updatePackage(id, {
      ...(input.bank_code !== undefined ? { bankCode: input.bank_code } : {}),
      ...(input.app_name_fa !== undefined ? { appNameFa: input.app_name_fa } : {}),
      ...(input.verified !== undefined ? { verified: input.verified } : {}),
      ...(input.active !== undefined ? { active: input.active } : {}),
    });
    const serialized = this.serializePackage(updated ?? before);
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: null,
      action: 'bank_package.update',
      entity: 'bank_package',
      entityId: id,
      before: { verified: before.verified, active: before.active, app_name_fa: before.appNameFa },
      after: serialized,
      ip,
    });
    return serialized;
  }

  async deletePackage(admin: AdminAuthContext, id: string, ip: string) {
    const before = await this.requireExistingPackage(id);
    await this.repo.deletePackage(id);
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: null,
      action: 'bank_package.delete',
      entity: 'bank_package',
      entityId: id,
      before: { bank_code: before.bankCode, package_name: before.packageName },
      after: null,
      ip,
    });
    return { ok: true };
  }

  private assertValidRegex(regex: string): void {
    const safety = validatePatternSafety(regex);
    if (!safety.ok) {
      throw new AppProblemException({
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Unsafe or Invalid Regex',
        detail: safety.reason ?? 'Regex failed safety validation',
      });
    }
  }

  private async triggerHotReload(): Promise<void> {
    await this.reloadCache();
    await this.redis.publish(RELOAD_CHANNEL, String(Date.now())).catch(() => undefined);
  }
}
