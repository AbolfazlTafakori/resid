'use client';

import { useQuery } from '@tanstack/react-query';
import { merchantBffFetch } from './api-client';

export interface PortalSettingsResponse {
  merchant_id: string;
  name: string;
  slug: string;
  has_webhook_secret: boolean;
  settings: {
    callbackUrl?: string | null;
    callbackButtonText?: string | null;
    successText?: string | null;
    supportUrl?: string | null;
    supportTelegram?: string | null;
    supportPhone?: string | null;
    maxAutoConfirmRial?: number | null;
    orderTtlMinutes?: number;
    cooldownMinutes?: number;
    exposeCardHolder?: boolean;
    exposeCardNumber?: boolean;
  };
  effective_auto_confirm_limit_rial: number | null;
  plan?: {
    name: string;
    display_name_fa: string;
    fee_percent: string;
    min_amount_rial: number;
    max_amount_rial: number | null;
    auto_confirm_limit_rial: number | null;
  } | null;
  settlement?: {
    paid_count: number;
    gross_rial: number;
    fee_rial: number;
    net_rial: number;
    paid_review_count: number;
    paid_review_rial: number;
  } | null;
}

export function useMerchantSettings() {
  return useQuery({
    queryKey: ['merchant-portal', 'settings'],
    queryFn: () => merchantBffFetch<PortalSettingsResponse>('settings'),
  });
}
