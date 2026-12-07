import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { MerchantRole } from '@resid/shared';
import type {
  AdminAuthContext,
  AuthenticatedRequest,
  DeviceAuthContext,
  MerchantAuthContext,
} from '../types/auth.types';

export const SCOPES_METADATA_KEY = 'resid:scopes';
export const ROLES_METADATA_KEY = 'resid:roles';
export const ALLOW_PENDING_SECURITY_KEY = 'resid:allowPendingSecurity';

export const RequireScopes = (...scopes: string[]) => SetMetadata(SCOPES_METADATA_KEY, scopes);
export const Roles = (...roles: MerchantRole[]) => SetMetadata(ROLES_METADATA_KEY, roles);
export const AllowPendingSecurity = () => SetMetadata(ALLOW_PENDING_SECURITY_KEY, true);

export const CurrentMerchant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): MerchantAuthContext => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.merchantAuth) {
      throw new Error('MerchantAuthContext missing on request');
    }
    return req.merchantAuth;
  },
);

export const CurrentDevice = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): DeviceAuthContext => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.deviceAuth) {
      throw new Error('DeviceAuthContext missing on request');
    }
    return req.deviceAuth;
  },
);

export const CurrentAdmin = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AdminAuthContext => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.adminAuth) {
      throw new Error('AdminAuthContext missing on request');
    }
    return req.adminAuth;
  },
);

export const CurrentMerchantScope = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.merchantScopeId) {
      throw new Error('merchantScopeId missing on request');
    }
    return req.merchantScopeId;
  },
);

export const ClientIp = createParamDecorator((_data: unknown, ctx: ExecutionContext): string => {
  const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
  const forwarded = req.header('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() ?? req.ip ?? 'unknown';
  }
  return req.ip ?? 'unknown';
});
