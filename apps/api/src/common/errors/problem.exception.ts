import { HttpException, type HttpStatus } from '@nestjs/common';
import type { ErrorCode } from '@resid/shared';

export interface ValidationIssue {
  path: string;
  message: string;
}

export class AppProblemException extends HttpException {
  readonly code: ErrorCode;
  readonly title: string;
  readonly detail: string;
  readonly errors?: ValidationIssue[];

  constructor(params: {
    status: HttpStatus | number;
    code: ErrorCode;
    title: string;
    detail: string;
    errors?: ValidationIssue[];
  }) {
    super(params.detail, params.status);
    this.code = params.code;
    this.title = params.title;
    this.detail = params.detail;
    this.errors = params.errors;
  }
}
