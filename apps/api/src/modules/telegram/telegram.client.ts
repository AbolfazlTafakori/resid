import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../common/config/app-config.service';

export interface InlineButton {
  text: string;
  callback_data: string;
}

/**
 * The little of Telegram's HTTP API this needs, written out rather than pulled in as a framework.
 *
 * Nothing here ever throws at the caller. A payment that has landed must not be undone, nor a
 * webhook retried by Telegram, because a message could not be delivered: the money is already in
 * the shop's account either way. Failures are logged and reported as false.
 */
@Injectable()
export class TelegramClient {
  private readonly logger = new Logger(TelegramClient.name);

  constructor(private readonly config: AppConfigService) {}

  get configured(): boolean {
    return Boolean(this.config.env.TELEGRAM_BOT_TOKEN && this.config.env.TELEGRAM_BOT_USERNAME);
  }

  get botUsername(): string | undefined {
    return this.config.env.TELEGRAM_BOT_USERNAME || undefined;
  }

  /**
   * Points the bot at this gateway, on boot rather than by hand: a bot pointed at the wrong address,
   * or at none, fails silently -- the shop hands out a link, the customer taps it, nothing happens.
   */
  async pointAtThisGateway(): Promise<void> {
    const base = this.config.env.PUBLIC_BASE_URL?.replace(/\/+$/, '');
    const secret = this.config.env.TELEGRAM_WEBHOOK_SECRET;
    if (!base || !secret) {
      this.logger.warn(
        'Telegram bot is set up but PUBLIC_BASE_URL or TELEGRAM_WEBHOOK_SECRET is missing, so no updates can arrive',
      );
      return;
    }
    const res = await this.call('setWebhook', {
      url: `${base}/v1/telegram/webhook`,
      secret_token: secret,
      allowed_updates: ['message', 'callback_query'],
      drop_pending_updates: true,
    });
    this.logger.log(res.ok ? 'Telegram bot is listening' : 'Telegram refused the webhook address');
  }

  private async call(method: string, body: unknown): Promise<{ ok: boolean; result?: unknown }> {
    const token = this.config.env.TELEGRAM_BOT_TOKEN;
    if (!token) return { ok: false };
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      const payload = (await res.json()) as { ok?: boolean; result?: unknown; description?: string };
      if (!res.ok || payload.ok !== true) {
        this.logger.warn(`Telegram ${method} refused: ${payload.description ?? res.status}`);
        return { ok: false };
      }
      return { ok: true, result: payload.result };
    } catch (error) {
      this.logger.warn(`Telegram ${method} failed: ${(error as Error).message}`);
      return { ok: false };
    }
  }

  /** Returns the id of the message sent, so it can be edited later instead of piling up replies. */
  async sendMessage(
    chatId: bigint,
    text: string,
    buttons?: InlineButton[][],
  ): Promise<number | null> {
    const res = await this.call('sendMessage', {
      chat_id: chatId.toString(),
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}),
    });
    const id = (res.result as { message_id?: number } | undefined)?.message_id;
    return typeof id === 'number' ? id : null;
  }

  async editMessage(
    chatId: bigint,
    messageId: number,
    text: string,
    buttons?: InlineButton[][],
  ): Promise<boolean> {
    const res = await this.call('editMessageText', {
      chat_id: chatId.toString(),
      message_id: messageId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}),
    });
    return res.ok;
  }

  /** Clears the spinner on a tapped button. Telegram shows one until this is answered. */
  async answerCallback(callbackId: string, text?: string): Promise<void> {
    await this.call('answerCallbackQuery', {
      callback_query_id: callbackId,
      ...(text ? { text, show_alert: false } : {}),
    });
  }
}
