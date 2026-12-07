import crypto from 'node:crypto';
import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { PinoLoggerService } from '../logger/pino-logger.service';
import { runWithRequestContext } from '../logger/request-context';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  constructor(private readonly logger: PinoLoggerService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    const headerReqId = req.header('x-request-id') ?? req.header('x-correlation-id');
    const requestId = headerReqId && headerReqId.trim().length > 0 ? headerReqId.trim() : crypto.randomUUID();
    const userAgent = (req.header('user-agent') ?? '').slice(0, 500);
    res.setHeader('X-Request-Id', requestId);

    const startNs = process.hrtime.bigint();

    return new Observable((subscriber) => {
      runWithRequestContext({ requestId, ip: req.ip, userAgent }, () => {
        next
          .handle()
          .pipe(
            tap({
              next: () => {
                const durationMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
                this.logger.info(
                  {
                    method: req.method,
                    path: req.originalUrl || req.url,
                    statusCode: res.statusCode,
                    durationMs: Math.round(durationMs * 100) / 100,
                  },
                  'http_request',
                );
              },
              error: (err: unknown) => {
                const durationMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
                this.logger.error(
                  err instanceof Error ? err.message : 'http_request_error',
                  {
                    method: req.method,
                    path: req.originalUrl || req.url,
                    durationMs: Math.round(durationMs * 100) / 100,
                  },
                );
              },
            }),
          )
          .subscribe(subscriber);
      });
    });
  }
}
