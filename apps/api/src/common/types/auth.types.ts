import type { MerchantRole, MerchantSettings, MerchantStatus, UserRole } from '@resid/shared';
import type { Request } from 'express';

export interface MerchantAuthContext {
  merchantId: string;
  apiKeyId: string;
  keyId: string;
  scopes: string[];
  settings: MerchantSettings;
}

export interface DeviceAuthContext {
  deviceId: string;
  deviceUuid: string;
  merchantId: string;
  cardId: string;
  cardBankCode: string;
  cardLast4: string;
  settings: MerchantSettings;
}

export interface AdminMembership {
  merchantId: string;
  role: MerchantRole;
  merchantStatus?: MerchantStatus;
}

export interface AdminAuthContext {
  userId: string;
  email: string;
  role?: UserRole;
  mustChangePassword?: boolean;
  totpRequired?: boolean;
  totpEnabled?: boolean;
  memberships: AdminMembership[];
}

export interface AuthenticatedRequest extends Request {
  rawBody?: Buffer;
  cookies: Record<string, string | undefined>;
  merchantAuth?: MerchantAuthContext;
  deviceAuth?: DeviceAuthContext;
  adminAuth?: AdminAuthContext;
  merchantScopeId?: string;
}
