import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { generateBase62Token } from '@resid/shared/server';
import { RedisService } from '../../common/redis/redis.service';
import { PaymentLinksPublicService } from '../payment-links/payment-links-public.service';
import { PaymentLinksService } from '../payment-links/payment-links.service';
import { TelegramClient } from './telegram.client';
import { TelegramRepository, type TelegramSessionRow } from './telegram.repository';
import {
  closedMessage,
  confirmedMessage,
  NO_PAYLOAD,
  notYetMessage,
  paymentMessage,
  TAKEN_BY_SOMEONE_ELSE,
  UNKNOWN_TOKEN,
} from './telegram.view';

/** Telegram allows 64 characters in a deep-link payload; this leaves room and is far past guessing. */
const TOKEN_LENGTH = 32;

interface TelegramUpdate {
  message?: { chat?: { id?: number }; text?: string };
  callback_query?: {
    id?: string;
    data?: string;
    message?: { chat?: { id?: number }; message_id?: number };
  };
}

@Injectable()
export class TelegramService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramService.name);

  constructor(
    private readonly repo: TelegramRepository,
    private readonly client: TelegramClient,
    private readonly publicLinks: PaymentLinksPublicService,
    private readonly links: PaymentLinksService,
    private readonly redis: RedisService,
  ) {}

  private unsubscribe: (() => Promise<void>) | null = null;

  async onModuleInit(): Promise<void> {
    if (!this.enabled) return;
    await this.client.pointAtThisGateway();
    try {
      this.unsubscribe = await this.redis.subscribePaidPaymentLink((publicId) => {
        void this.announcePaid(publicId);
      });
    } catch (error) {
      // Without this the bot simply stays quiet until the customer asks; it is not worth refusing
      // to start the whole gateway over.
      this.logger.warn(`Telegram could not listen for payments: ${(error as Error).message}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.unsubscribe?.().catch(() => undefined);
  }

  get enabled(): boolean {
    return this.client.configured;
  }

  /**
   * A way into the bot for one payment and no other. Handed to the shop when the payment is made,
   * so the shop's own bot can send its customer here without the shop giving up its bot's token.
   */
  async openSession(input: {
    paymentLinkId: string;
    merchantId: string;
    expiresAt: Date;
  }): Promise<{ token: string; url: string } | null> {
    if (!this.enabled) return null;
    const token = generateBase62Token(TOKEN_LENGTH);
    await this.repo.create({ ...input, token });
    return {
      token,
      url: `https://t.me/${this.client.botUsername}?start=${token}`,
    };
  }

  /**
   * The address a shop gives its customer so the payment happens in Telegram. Asked for per payment,
   * because the token is per payment: that is what lets one shared bot serve every shop without any
   * of them handing over their own bot.
   */
  async linkForPayment(
    merchantId: string,
    linkPublicId: string,
  ): Promise<{ url: string; expires_at: string }> {
    if (!this.enabled) {
      throw new ServiceUnavailableException('The Telegram bot is not set up on this gateway');
    }
    const link = await this.repo.findLinkForMerchant(linkPublicId, merchantId);
    if (!link) throw new NotFoundException('No such payment link');
    if (link.status !== 'pending') {
      throw new ConflictException('That payment is no longer open');
    }
    const session = await this.openSession({
      paymentLinkId: link.id,
      merchantId,
      expiresAt: link.expiresAt,
    });
    if (!session) {
      throw new ServiceUnavailableException('The Telegram bot is not set up on this gateway');
    }
    return { url: session.url, expires_at: link.expiresAt.toISOString() };
  }

  /** Everything Telegram sends. Never throws: a thrown error here only earns a retry of the same update. */
  async handleUpdate(update: TelegramUpdate): Promise<void> {
    try {
      if (update.callback_query) await this.onButton(update.callback_query);
      else if (update.message) await this.onMessage(update.message);
    } catch (error) {
      this.logger.error(`Telegram update failed: ${(error as Error).message}`);
    }
  }

  private async onMessage(message: NonNullable<TelegramUpdate['message']>): Promise<void> {
    const chatId = message.chat?.id;
    if (chatId === undefined) return;
    const chat = BigInt(chatId);
    const text = (message.text ?? '').trim();

    if (!text.startsWith('/start')) {
      await this.client.sendMessage(chat, NO_PAYLOAD);
      return;
    }
    const payload = text.slice('/start'.length).trim();
    if (!payload) {
      await this.client.sendMessage(chat, NO_PAYLOAD);
      return;
    }

    const session = await this.repo.findByToken(payload);
    if (!session || session.expiresAt.getTime() < Date.now()) {
      await this.client.sendMessage(chat, UNKNOWN_TOKEN);
      return;
    }
    if (!(await this.repo.claimForChat(session.id, chat))) {
      await this.client.sendMessage(chat, TAKEN_BY_SOMEONE_ELSE);
      return;
    }
    await this.showPayment(session, chat);
  }

  private async showPayment(session: TelegramSessionRow, chat: bigint): Promise<void> {
    const link = await this.loadLink(session);
    if (!link) {
      await this.client.sendMessage(chat, UNKNOWN_TOKEN);
      return;
    }
    if (link.status !== 'pending') {
      await this.client.sendMessage(chat, closedMessage(link.status));
      await this.repo.close(session.id);
      return;
    }
    const { text, buttons } = paymentMessage(link);
    const messageId = await this.client.sendMessage(chat, text, buttons);
    if (messageId !== null) await this.repo.rememberMessage(session.id, messageId);
  }

  private async onButton(
    query: NonNullable<TelegramUpdate['callback_query']>,
  ): Promise<void> {
    const chatId = query.message?.chat?.id;
    const callbackId = query.id;
    if (chatId === undefined || !callbackId) return;
    const chat = BigInt(chatId);
    const messageId = query.message?.message_id;

    const sessions = await this.repo.findOpenSessionsForChat(chat);
    const session = sessions.find((s) => s.messageId === messageId) ?? sessions[0];
    if (!session) {
      await this.client.answerCallback(callbackId, 'این پرداخت دیگر باز نیست.');
      return;
    }

    const link = await this.loadLink(session);
    if (!link) {
      await this.client.answerCallback(callbackId, 'این پرداخت پیدا نشد.');
      return;
    }

    if (query.data === 'cancel') {
      await this.onCancelTapped(session, chat, callbackId, link);
      return;
    }
    await this.onPaidTapped(session, chat, callbackId, link);
  }

  private async onCancelTapped(
    session: TelegramSessionRow,
    chat: bigint,
    callbackId: string,
    link: Awaited<ReturnType<TelegramService['loadLink']>> & object,
  ): Promise<void> {
    if (link.status === 'pending') await this.links.cancelByCustomer(link.id);
    await this.client.answerCallback(callbackId, 'لغو شد.');
    await this.replace(session, chat, closedMessage('cancelled'));
    await this.repo.close(session.id);
  }

  /**
   * The customer says they have transferred. Nothing here confirms anything: only a bank message
   * can do that, so this reports what the gateway already knows and no more.
   */
  private async onPaidTapped(
    session: TelegramSessionRow,
    chat: bigint,
    callbackId: string,
    link: Awaited<ReturnType<TelegramService['loadLink']>> & object,
  ): Promise<void> {
    if (link.status === 'paid') {
      await this.client.answerCallback(callbackId, 'تأیید شد ✅');
      await this.replace(session, chat, confirmedMessage(link));
      await this.repo.close(session.id);
      return;
    }
    if (link.status !== 'pending') {
      await this.client.answerCallback(callbackId);
      await this.replace(session, chat, closedMessage(link.status));
      await this.repo.close(session.id);
      return;
    }
    await this.client.answerCallback(callbackId, 'هنوز نرسیده است.');
    await this.client.sendMessage(chat, notYetMessage(link));
  }

  /** Called when a deposit is matched, so the customer hears it without having to ask. */
  async announcePaid(linkPublicId: string): Promise<void> {
    if (!this.enabled) return;
    const sessions = await this.repo.findOpenSessionsForLinkPublicId(linkPublicId);
    for (const session of sessions) {
      if (session.chatId === null) continue;
      const link = await this.loadLink(session);
      if (!link) continue;
      await this.replace(session, session.chatId, confirmedMessage(link));
      await this.repo.close(session.id);
    }
  }

  private async replace(
    session: TelegramSessionRow,
    chat: bigint,
    text: string,
  ): Promise<void> {
    if (session.messageId !== null) {
      // Editing the message the customer is looking at, rather than adding another, so the card and
      // the amount stop being tappable the moment they stop being valid.
      const edited = await this.client.editMessage(chat, session.messageId, text);
      if (edited) return;
    }
    await this.client.sendMessage(chat, text);
  }

  private async loadLink(session: TelegramSessionRow) {
    const publicId = await this.repo.findLinkPublicId(session.paymentLinkId);
    if (!publicId) return null;
    try {
      return await this.publicLinks.getPublicLink(publicId);
    } catch {
      return null;
    }
  }
}
