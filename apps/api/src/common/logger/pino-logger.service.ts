import { Injectable, type LoggerService } from '@nestjs/common';
import pino, { type Logger } from 'pino';
import { AppConfigService } from '../config/app-config.service';
import { getRequestContext } from './request-context';

@Injectable()
export class PinoLoggerService implements LoggerService {
  readonly root: Logger;

  constructor(config: AppConfigService) {
    this.root = pino({
      level: config.env.LOG_LEVEL,
      base: { service: 'resid-api' },
      timestamp: pino.stdTimeFunctions.isoTime,
    });
  }

  private withContext(extra?: Record<string, unknown>): Record<string, unknown> {
    const ctx = getRequestContext();
    return {
      ...(ctx?.requestId ? { requestId: ctx.requestId } : {}),
      ...(ctx?.merchantId ? { merchantId: ctx.merchantId } : {}),
      ...(ctx?.orderId ? { orderId: ctx.orderId } : {}),
      ...(ctx?.deviceId ? { deviceId: ctx.deviceId } : {}),
      ...(ctx?.userId ? { userId: ctx.userId } : {}),
      ...extra,
    };
  }

  log(message: unknown, ...optionalParams: unknown[]): void {
    const meta = this.extractMeta(optionalParams);
    this.root.info(this.withContext(meta), typeof message === 'string' ? message : JSON.stringify(message));
  }

  error(message: unknown, ...optionalParams: unknown[]): void {
    const meta = this.extractMeta(optionalParams);
    this.root.error(this.withContext(meta), typeof message === 'string' ? message : JSON.stringify(message));
  }

  warn(message: unknown, ...optionalParams: unknown[]): void {
    const meta = this.extractMeta(optionalParams);
    this.root.warn(this.withContext(meta), typeof message === 'string' ? message : JSON.stringify(message));
  }

  debug(message: unknown, ...optionalParams: unknown[]): void {
    const meta = this.extractMeta(optionalParams);
    this.root.debug(this.withContext(meta), typeof message === 'string' ? message : JSON.stringify(message));
  }

  verbose(message: unknown, ...optionalParams: unknown[]): void {
    const meta = this.extractMeta(optionalParams);
    this.root.trace(this.withContext(meta), typeof message === 'string' ? message : JSON.stringify(message));
  }

  info(meta: Record<string, unknown>, message: string): void {
    this.root.info(this.withContext(meta), message);
  }

  private extractMeta(optionalParams: unknown[]): Record<string, unknown> {
    const first = optionalParams[0];
    if (typeof first === 'string') {
      return { context: first };
    }
    if (typeof first === 'object' && first !== null) {
      return first as Record<string, unknown>;
    }
    return {};
  }
}
