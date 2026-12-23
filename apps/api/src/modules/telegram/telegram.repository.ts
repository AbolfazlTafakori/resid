import { Injectable } from '@nestjs/common';
import { paymentLinks, telegramSessions } from '@resid/db';
import { and, desc, eq, isNull, or } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';

export interface TelegramSessionRow {
  id: string;
  token: string;
  paymentLinkId: string;
  merchantId: string;
  chatId: bigint | null;
  messageId: number | null;
  status: string;
  expiresAt: Date;
}

@Injectable()
export class TelegramRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  private get db() {
    return this.drizzle.db;
  }

  async create(input: {
    token: string;
    paymentLinkId: string;
    merchantId: string;
    expiresAt: Date;
  }): Promise<TelegramSessionRow> {
    const [row] = await this.db.insert(telegramSessions).values(input).returning();
    return row as TelegramSessionRow;
  }

  async findByToken(token: string): Promise<TelegramSessionRow | null> {
    const [row] = await this.db
      .select()
      .from(telegramSessions)
      .where(eq(telegramSessions.token, token))
      .limit(1);
    return (row as TelegramSessionRow | undefined) ?? null;
  }

  /**
   * Binds the chat that opened the token, and only if nobody has it yet. Written as one conditional
   * update rather than a read followed by a write, so two taps arriving together cannot both think
   * they were first and leave the session pointing at the second chat.
   */
  async claimForChat(sessionId: string, chatId: bigint): Promise<boolean> {
    const rows = await this.db
      .update(telegramSessions)
      .set({ chatId, status: 'open', openedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(telegramSessions.id, sessionId),
          or(isNull(telegramSessions.chatId), eq(telegramSessions.chatId, chatId)),
        ),
      )
      .returning({ id: telegramSessions.id });
    return rows.length > 0;
  }

  async rememberMessage(sessionId: string, messageId: number): Promise<void> {
    await this.db
      .update(telegramSessions)
      .set({ messageId, updatedAt: new Date() })
      .where(eq(telegramSessions.id, sessionId));
  }

  async close(sessionId: string): Promise<void> {
    await this.db
      .update(telegramSessions)
      .set({ status: 'closed', updatedAt: new Date() })
      .where(eq(telegramSessions.id, sessionId));
  }

  /** The chats waiting on a payment, so the bot can speak the moment it is confirmed. */
  async findOpenSessionsForLink(paymentLinkId: string): Promise<TelegramSessionRow[]> {
    return await this.db
      .select()
      .from(telegramSessions)
      .where(
        and(eq(telegramSessions.paymentLinkId, paymentLinkId), eq(telegramSessions.status, 'open')),
      );
  }

  /** The payments this chat has open, newest first: what a tapped button must be about. */
  async findOpenSessionsForChat(chatId: bigint): Promise<TelegramSessionRow[]> {
    return await this.db
      .select()
      .from(telegramSessions)
      .where(and(eq(telegramSessions.chatId, chatId), eq(telegramSessions.status, 'open')))
      .orderBy(desc(telegramSessions.createdAt))
      .limit(10);
  }

  async findOpenSessionsForLinkPublicId(publicId: string): Promise<TelegramSessionRow[]> {
    const rows = await this.db
      .select({ s: telegramSessions })
      .from(telegramSessions)
      .innerJoin(paymentLinks, eq(paymentLinks.id, telegramSessions.paymentLinkId))
      .where(and(eq(paymentLinks.publicId, publicId), eq(telegramSessions.status, 'open')));
    return rows.map((r) => r.s as TelegramSessionRow);
  }

  /** The link a shop is asking about, and only if it is that shop's own. */
  async findLinkForMerchant(
    publicId: string,
    merchantId: string,
  ): Promise<{ id: string; status: string; expiresAt: Date } | null> {
    const [row] = await this.db
      .select({
        id: paymentLinks.id,
        status: paymentLinks.status,
        expiresAt: paymentLinks.expiresAt,
      })
      .from(paymentLinks)
      .where(and(eq(paymentLinks.publicId, publicId), eq(paymentLinks.merchantId, merchantId)))
      .limit(1);
    return row ?? null;
  }

  async findLinkPublicId(paymentLinkId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ publicId: paymentLinks.publicId })
      .from(paymentLinks)
      .where(eq(paymentLinks.id, paymentLinkId))
      .limit(1);
    return row?.publicId ?? null;
  }
}
