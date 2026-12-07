import { HttpStatus, Injectable } from '@nestjs/common';
import {
  bankSenders,
  inboundMessages,
  merchants,
  senderWhitelistProposals,
} from '@resid/db';
import {
  type CreateSenderProposalInput,
  ERROR_CODES,
  type ReviewSenderProposalInput,
  type SenderProposalStatus,
} from '@resid/shared';
import { and, desc, eq, type SQL } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';
import { AppProblemException } from '../../common/errors/problem.exception';
import { AuditService } from '../audit/audit.service';
import { BankPatternsService } from '../bank-patterns/bank-patterns.service';

@Injectable()
export class SenderProposalsService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly bankPatterns: BankPatternsService,
    private readonly audit: AuditService,
  ) {}

  private async assertOwnInboundIfProvided(merchantId: string, inboundId?: string): Promise<void> {
    if (!inboundId) return;
    const inboundRows = await this.drizzle.db
      .select({ id: inboundMessages.id })
      .from(inboundMessages)
      .where(and(eq(inboundMessages.id, inboundId), eq(inboundMessages.merchantId, merchantId)))
      .limit(1);
    if (inboundRows.length === 0) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Inbound Message Not Found',
        detail: 'Referenced inbound message does not exist for this merchant',
      });
    }
  }

  async createProposal(
    merchantId: string,
    userId: string,
    input: CreateSenderProposalInput,
    ip: string,
  ) {
    await this.assertOwnInboundIfProvided(merchantId, input.inbound_id);

    const inserted = await this.drizzle.db
      .insert(senderWhitelistProposals)
      .values({
        merchantId,
        inboundId: input.inbound_id ?? null,
        bankCode: input.bank_code.trim().toLowerCase(),
        sender: input.sender.trim(),
        note: input.note?.trim() ?? null,
        status: 'pending',
        proposedByUserId: userId,
      })
      .returning();

    const row = inserted[0];
    if (!row) throw new Error('Failed to create sender whitelist proposal');
    await this.audit.log({
      actorUserId: userId,
      merchantId,
      action: 'sender_proposal.create',
      entity: 'sender_whitelist_proposal',
      entityId: row.id,
      before: null,
      after: { bank_code: row.bankCode, sender: row.sender, inbound_id: row.inboundId },
      ip,
    });

    return {
      id: row.id,
      merchant_id: row.merchantId,
      inbound_id: row.inboundId,
      bank_code: row.bankCode,
      sender: row.sender,
      note: row.note,
      status: row.status,
      created_at: row.createdAt.toISOString(),
    };
  }

  async listProposals(params: { merchantId?: string; status?: SenderProposalStatus }) {
    const conditions: SQL[] = [];
    if (params.merchantId) conditions.push(eq(senderWhitelistProposals.merchantId, params.merchantId));
    if (params.status) conditions.push(eq(senderWhitelistProposals.status, params.status));

    const rows = await this.drizzle.db
      .select({
        proposal: senderWhitelistProposals,
        merchantName: merchants.name,
      })
      .from(senderWhitelistProposals)
      .leftJoin(merchants, eq(senderWhitelistProposals.merchantId, merchants.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(senderWhitelistProposals.createdAt))
      .limit(100);

    return {
      items: rows.map(({ proposal, merchantName }) => ({
        id: proposal.id,
        merchant_id: proposal.merchantId,
        merchant_name: merchantName ?? null,
        inbound_id: proposal.inboundId,
        bank_code: proposal.bankCode,
        sender: proposal.sender,
        note: proposal.note,
        status: proposal.status,
        reviewed_at: proposal.reviewedAt?.toISOString() ?? null,
        created_at: proposal.createdAt.toISOString(),
      })),
    };
  }

  private async commitProposalReviewInTx(params: {
    proposal: typeof senderWhitelistProposals.$inferSelect;
    reviewerUserId: string;
    nextStatus: 'approved' | 'rejected';
    note?: string;
    now: Date;
  }) {
    return this.drizzle.db.transaction(async (tx) => {
      const resRows = await tx
        .update(senderWhitelistProposals)
        .set({
          status: params.nextStatus,
          reviewedByUserId: params.reviewerUserId,
          reviewedAt: params.now,
          ...(params.note ? { note: params.note } : {}),
          updatedAt: params.now,
        })
        .where(eq(senderWhitelistProposals.id, params.proposal.id))
        .returning();

      if (params.nextStatus === 'approved') {
        await tx
          .insert(bankSenders)
          .values({ bankCode: params.proposal.bankCode, sender: params.proposal.sender })
          .onConflictDoNothing();
      }
      return resRows[0] ?? params.proposal;
    });
  }

  async reviewProposal(
    proposalId: string,
    reviewerUserId: string,
    input: ReviewSenderProposalInput,
    ip: string,
  ) {
    const existingRows = await this.drizzle.db
      .select()
      .from(senderWhitelistProposals)
      .where(eq(senderWhitelistProposals.id, proposalId))
      .limit(1);
    const before = existingRows[0];
    if (!before) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Proposal Not Found',
        detail: 'Sender whitelist proposal does not exist',
      });
    }
    if (before.status !== 'pending') {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.CONFLICT,
        title: 'Proposal Already Reviewed',
        detail: `Proposal is already "${before.status}"`,
      });
    }

    const nextStatus = input.action === 'approve' ? ('approved' as const) : ('rejected' as const);
    const updated = await this.commitProposalReviewInTx({
      proposal: before,
      reviewerUserId,
      nextStatus,
      ...(input.note ? { note: input.note } : {}),
      now: new Date(),
    });
    if (nextStatus === 'approved') await this.bankPatterns.reloadCache();

    await this.audit.log({
      actorUserId: reviewerUserId,
      merchantId: before.merchantId,
      action: `sender_proposal.${input.action}`,
      entity: 'sender_whitelist_proposal',
      entityId: proposalId,
      before: { status: before.status },
      after: { status: nextStatus, bank_code: before.bankCode, sender: before.sender },
      ip,
    });

    return {
      id: updated.id,
      status: updated.status,
      bank_code: updated.bankCode,
      sender: updated.sender,
      reviewed_at: updated.reviewedAt?.toISOString() ?? null,
    };
  }
}
