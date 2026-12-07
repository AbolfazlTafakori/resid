import { Injectable } from '@nestjs/common';
import { bankPackages, bankPatterns, bankSenders } from '@resid/db';
import type { BankPatternFields } from '@resid/shared';
import { and, asc, count, desc, eq, type SQL } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';
import { executePaginatedQuery } from '../../common/db/pagination.util';

@Injectable()
export class BankPatternsRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async findAllActive() {
    const [patterns, senders] = await Promise.all([
      this.drizzle.db
        .select()
        .from(bankPatterns)
        .where(eq(bankPatterns.active, true))
        .orderBy(asc(bankPatterns.priority), desc(bankPatterns.version)),
      this.drizzle.db.select().from(bankSenders),
    ]);
    return { patterns, senders };
  }

  async findPaginated(params: {
    bankCode?: string;
    active?: boolean;
    page: number;
    limit: number;
    exportAll?: boolean;
  }) {
    const conditions: SQL[] = [];
    if (params.bankCode) {
      conditions.push(eq(bankPatterns.bankCode, params.bankCode));
    }
    if (params.active !== undefined) {
      conditions.push(eq(bankPatterns.active, params.active));
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    return executePaginatedQuery({
      page: params.page,
      limit: params.limit,
      exportAll: params.exportAll,
      runTotal: () =>
        this.drizzle.db.select({ count: count() }).from(bankPatterns).where(whereClause),
      runRows: (offset, limit) =>
        this.drizzle.db
          .select()
          .from(bankPatterns)
          .where(whereClause)
          .orderBy(asc(bankPatterns.priority), desc(bankPatterns.version))
          .limit(limit)
          .offset(offset),
    });
  }

  async findById(id: string) {
    const rows = await this.drizzle.db
      .select()
      .from(bankPatterns)
      .where(eq(bankPatterns.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async create(params: {
    bankCode: string;
    priority: number;
    regex: string;
    fields: BankPatternFields;
    active: boolean;
    createdBy: string;
  }) {
    const inserted = await this.drizzle.db
      .insert(bankPatterns)
      .values({
        bankCode: params.bankCode,
        priority: params.priority,
        regex: params.regex,
        fields: params.fields,
        active: params.active,
        version: 1,
        createdBy: params.createdBy,
      })
      .returning();
    return inserted[0] ?? null;
  }

  async update(
    id: string,
    patch: Partial<{
      bankCode: string;
      priority: number;
      regex: string;
      fields: BankPatternFields;
      active: boolean;
      version: number;
    }>,
  ) {
    const updated = await this.drizzle.db
      .update(bankPatterns)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(bankPatterns.id, id))
      .returning();
    return updated[0] ?? null;
  }

  async remove(id: string) {
    const deleted = await this.drizzle.db
      .delete(bankPatterns)
      .where(eq(bankPatterns.id, id))
      .returning();
    return deleted[0] ?? null;
  }

  async findByBankCode(bankCode: string) {
    return this.drizzle.db
      .select()
      .from(bankPatterns)
      .where(eq(bankPatterns.bankCode, bankCode))
      .orderBy(asc(bankPatterns.priority), desc(bankPatterns.version));
  }

  async addVerifiedSample(id: string, sampleText: string) {
    const existing = await this.findById(id);
    if (!existing) return null;
    const trimmed = sampleText.trim();
    const current = Array.isArray(existing.verifiedSamples) ? existing.verifiedSamples : [];
    const nextSamples = current.includes(trimmed) ? current : [trimmed, ...current].slice(0, 25);
    const updated = await this.drizzle.db
      .update(bankPatterns)
      .set({ verifiedSamples: nextSamples, updatedAt: new Date() })
      .where(eq(bankPatterns.id, id))
      .returning();
    return updated[0] ?? null;
  }

  async listSenders() {
    return this.drizzle.db.select().from(bankSenders).orderBy(asc(bankSenders.bankCode));
  }

  async upsertSender(bankCode: string, sender: string) {
    await this.drizzle.db
      .insert(bankSenders)
      .values({ bankCode, sender })
      .onConflictDoNothing();
    return { bank_code: bankCode, sender };
  }

  async deleteSender(bankCode: string, sender: string) {
    await this.drizzle.db
      .delete(bankSenders)
      .where(and(eq(bankSenders.bankCode, bankCode), eq(bankSenders.sender, sender)));
  }

  async listPackages() {
    return this.drizzle.db
      .select()
      .from(bankPackages)
      .orderBy(asc(bankPackages.bankCode), asc(bankPackages.packageName));
  }

  async findPackageById(id: string) {
    const rows = await this.drizzle.db
      .select()
      .from(bankPackages)
      .where(eq(bankPackages.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async upsertPackage(params: {
    bankCode: string;
    packageName: string;
    appNameFa: string;
    verified: boolean;
    active: boolean;
  }) {
    const rows = await this.drizzle.db
      .insert(bankPackages)
      .values(params)
      .onConflictDoUpdate({
        target: bankPackages.packageName,
        set: {
          bankCode: params.bankCode,
          appNameFa: params.appNameFa,
          verified: params.verified,
          active: params.active,
          updatedAt: new Date(),
        },
      })
      .returning();
    return rows[0] ?? null;
  }

  async updatePackage(
    id: string,
    patch: Partial<{ bankCode: string; appNameFa: string; verified: boolean; active: boolean }>,
  ) {
    const rows = await this.drizzle.db
      .update(bankPackages)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(bankPackages.id, id))
      .returning();
    return rows[0] ?? null;
  }

  async deletePackage(id: string) {
    const rows = await this.drizzle.db
      .delete(bankPackages)
      .where(eq(bankPackages.id, id))
      .returning();
    return rows[0] ?? null;
  }
}
