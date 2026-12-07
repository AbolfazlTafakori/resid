import { HttpStatus, Injectable, type PipeTransform } from '@nestjs/common';
import { ERROR_CODES } from '@resid/shared';
import type { ZodType } from 'zod';
import { AppProblemException } from '../errors/problem.exception';

@Injectable()
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      throw new AppProblemException({
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Validation Error',
        detail: 'One or more request fields failed validation',
        errors: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.') || 'root',
          message: issue.message,
        })),
      });
    }
    return parsed.data;
  }
}
