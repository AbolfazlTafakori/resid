import { TEHRAN_DAY_MS } from './report-period';
import { z } from 'zod';

const MAX_REPORT_DAYS = 366;

export const salesQuerySchema = z
  .object({
    merchant_id: z.uuid().optional(),
    days: z.coerce.number().int().min(1).max(MAX_REPORT_DAYS).optional(),
    from: z.iso.datetime({ offset: true }).optional(),
    to: z.iso.datetime({ offset: true }).optional(),
    export: z.enum(['csv']).optional(),
  })
  .refine(
    ({ from, to }) => {
      if (!from) return true;
      const span = (to ? Date.parse(to) : Date.now()) - Date.parse(from);
      return span > 0 && span <= MAX_REPORT_DAYS * TEHRAN_DAY_MS;
    },
    { error: `"from" must be before "to" and at most ${MAX_REPORT_DAYS} days earlier` },
  );
export type SalesQuery = z.infer<typeof salesQuerySchema>;

export const appSalesQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(MAX_REPORT_DAYS).default(30),
});
export type AppSalesQuery = z.infer<typeof appSalesQuerySchema>;

export const createReportViewerSchema = z.object({
  label: z.string().trim().min(1).max(120),
});
export type CreateReportViewerInput = z.infer<typeof createReportViewerSchema>;

export const connectReportViewerSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{8}$/, 'Access code must be exactly 8 numeric digits'),
});
export type ConnectReportViewerInput = z.infer<typeof connectReportViewerSchema>;
