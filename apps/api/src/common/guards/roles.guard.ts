import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ERROR_CODES, type MerchantRole } from '@resid/shared';
import { ROLES_METADATA_KEY } from '../decorators/auth.decorators';
import { AppProblemException } from '../errors/problem.exception';
import { TenancyService } from '../tenancy/tenancy.service';
import type { AuthenticatedRequest } from '../types/auth.types';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenancy: TenancyService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<MerchantRole[] | undefined>(
      ROLES_METADATA_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const admin = req.adminAuth;
    if (!admin) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Unauthorized',
        detail: 'Admin authentication required',
      });
    }

    if (admin.role === 'merchant') {
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
        title: 'Forbidden',
        detail: 'Owner console endpoint cannot be accessed with a merchant account',
      });
    }

    const paramMerchantId =
      typeof req.params.merchantId === 'string'
        ? req.params.merchantId
        : typeof req.query.merchant_id === 'string'
          ? req.query.merchant_id
          : undefined;

    const targetMerchantId =
      paramMerchantId ??
      (this.tenancy.isSingleTenant ? await this.tenancy.getSingleTenantMerchantId() : undefined);

    const matchingMemberships = targetMerchantId
      ? admin.memberships.filter((m) => m.merchantId === targetMerchantId)
      : admin.memberships;

    const authorized = matchingMemberships.some((m) => requiredRoles.includes(m.role));
    if (!authorized) {
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
        title: 'Forbidden',
        detail: `Required role: ${requiredRoles.join(' | ')}`,
      });
    }

    return true;
  }
}
