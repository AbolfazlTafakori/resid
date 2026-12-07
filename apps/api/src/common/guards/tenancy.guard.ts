import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ERROR_CODES } from '@resid/shared';
import { AppProblemException } from '../errors/problem.exception';
import { patchRequestContext } from '../logger/request-context';
import type { AuthenticatedRequest } from '../types/auth.types';

function readCandidateMerchantId(req: AuthenticatedRequest): string | undefined {
  const paramId = req.params.merchantId;
  if (typeof paramId === 'string' && paramId.trim().length > 0) {
    return paramId.trim();
  }
  const queryId = req.query.merchant_id;
  if (typeof queryId === 'string' && queryId.trim().length > 0) {
    return queryId.trim();
  }
  const body = req.body as Record<string, unknown> | undefined;
  if (body && typeof body.merchant_id === 'string' && body.merchant_id.trim().length > 0) {
    return body.merchant_id.trim();
  }
  return undefined;
}

/**
 * Single authoritative tenant isolation guard for every /v1/merchant/* endpoint.
 * Enforces `users.role === 'merchant'`, active merchant membership, and rejects
 * any cross-tenant parameter/query/body override.
 */
@Injectable()
export class TenancyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const admin = req.adminAuth;
    if (!admin) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Unauthorized',
        detail: 'Missing merchant portal session',
      });
    }

    if (admin.role !== 'merchant') {
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
        title: 'Forbidden',
        detail: 'Merchant self-service portal requires a merchant account',
      });
    }

    const membership = admin.memberships[0];
    if (!membership || admin.memberships.length !== 1) {
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
        title: 'Forbidden',
        detail: 'Merchant user must be bound to exactly one active merchant',
      });
    }

    if (membership.merchantStatus === 'suspended') {
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
        title: 'Merchant Suspended',
        detail: 'Merchant account is suspended',
      });
    }

    const requestedId = readCandidateMerchantId(req);
    if (requestedId && requestedId !== membership.merchantId) {
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
        title: 'Forbidden',
        detail: 'Cross-merchant access denied',
      });
    }

    req.merchantScopeId = membership.merchantId;
    patchRequestContext({ merchantId: membership.merchantId });
    return true;
  }
}
