import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ERROR_CODES, type ErrorCode, type ProblemDetails } from '@resid/shared';
import type { Request, Response } from 'express';
import { getRequestContext } from '../logger/request-context';
import { AppProblemException } from '../errors/problem.exception';

function statusToDefaultCode(status: number): ErrorCode {
  switch (status) {
    case 400:
      return ERROR_CODES.VALIDATION_ERROR;
    case 401:
      return ERROR_CODES.UNAUTHORIZED;
    case 403:
      return ERROR_CODES.FORBIDDEN;
    case 404:
      return ERROR_CODES.NOT_FOUND;
    case 409:
      return ERROR_CODES.CONFLICT;
    case 429:
      return ERROR_CODES.RATE_LIMITED;
    default:
      return ERROR_CODES.VALIDATION_ERROR;
  }
}

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private extractHttpDetails(exception: HttpException): {
    status: number;
    code: ErrorCode;
    title: string;
    detail: string;
  } {
    const status = exception.getStatus();
    const code = statusToDefaultCode(status);
    const response = exception.getResponse();
    if (typeof response === 'string') {
      return { status, code, title: exception.name, detail: response };
    }
    const record = response as Record<string, unknown>;
    const detail = Array.isArray(record.message)
      ? record.message.map(String).join('; ')
      : typeof record.message === 'string'
        ? record.message
        : exception.message;
    const title = typeof record.error === 'string' ? record.error : exception.name;
    return { status, code, title, detail };
  }

  private resolveExceptionDetails(exception: unknown): {
    status: number;
    code: ErrorCode;
    title: string;
    detail: string;
    errors?: Array<{ path: string; message: string }>;
  } {
    if (exception instanceof AppProblemException) {
      return {
        status: exception.getStatus(),
        code: exception.code,
        title: exception.title,
        detail: exception.detail,
        errors: exception.errors,
      };
    }
    if (exception instanceof HttpException) {
      return this.extractHttpDetails(exception);
    }
    const detail =
      exception instanceof Error && process.env.NODE_ENV !== 'production'
        ? exception.message
        : 'An unexpected error occurred';
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: ERROR_CODES.CONFLICT,
      title: 'Internal Server Error',
      detail,
    };
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const reqCtx = getRequestContext();
    const resolved = this.resolveExceptionDetails(exception);

    const problem: ProblemDetails = {
      type: `https://resid.ir/errors/${resolved.code.toLowerCase()}`,
      title: resolved.title,
      status: resolved.status,
      detail: resolved.detail,
      instance: req.originalUrl || req.url,
      code: resolved.code,
      ...(reqCtx?.requestId ? { requestId: reqCtx.requestId } : {}),
      ...(resolved.errors ? { errors: resolved.errors } : {}),
    };

    res.status(resolved.status).type('application/problem+json').json(problem);
  }
}
