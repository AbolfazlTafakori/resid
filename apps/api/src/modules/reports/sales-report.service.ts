import { HttpStatus, Injectable } from '@nestjs/common';
import { bigIntRialToSafeNumber, ERROR_CODES } from '@resid/shared';
import { AppProblemException } from '../../common/errors/problem.exception';
import { TenancyService } from '../../common/tenancy/tenancy.service';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { type ReportPeriod, resolveReportPeriod } from './report-period';
import type { SalesQuery } from './reports.dto';
import { SalesReportRepository } from './sales-report.repository';

const NO_SALES = { orderCount: 0, grossRial: '0' };

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

@Injectable()
export class SalesReportService {
  constructor(
    private readonly repo: SalesReportRepository,
    private readonly tenancy: TenancyService,
  ) {}

  /** One row per shop the reader may see, so that shops can be compared side by side. */
  async compareShops(admin: AdminAuthContext, query: SalesQuery) {
    const allowed = admin.memberships.map((m) => m.merchantId);
    const scoped = await this.tenancy.resolveMerchantScope(query.merchant_id, allowed);
    const period = resolveReportPeriod(query);
    const shops = await this.buildShops(scoped ? [scoped] : allowed, period);
    return {
      from: period.from.toISOString(),
      to: period.to.toISOString(),
      shops,
      totals: {
        paid_count: sum(shops.map((shop) => shop.paid_count)),
        gross_rial: sum(shops.map((shop) => shop.gross_rial)),
        previous_gross_rial: sum(shops.map((shop) => shop.previous_gross_rial)),
        reversed_count: sum(shops.map((shop) => shop.reversed_count)),
        reversed_rial: sum(shops.map((shop) => shop.reversed_rial)),
      },
    };
  }

  /** The sales of one shop only. The caller has already proved access to it. */
  async forShop(merchantId: string, query: { days?: number; from?: string; to?: string }) {
    const period = resolveReportPeriod(query);
    const [shops, recent] = await Promise.all([
      this.buildShops([merchantId], period),
      this.repo.recentSales(merchantId, period),
    ]);
    const shop = shops[0];
    if (!shop) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Merchant Not Found',
        detail: 'Merchant record not found',
      });
    }
    return {
      from: period.from.toISOString(),
      to: period.to.toISOString(),
      shop,
      recent_sales: recent.map((sale) => ({
        order_ref: sale.orderRef,
        amount_rial: bigIntRialToSafeNumber(sale.amountRial),
        paid_at: sale.paidAt?.toISOString() ?? null,
        bank_code: sale.bankCode,
        card_number_masked: sale.cardMasked,
      })),
    };
  }

  private async buildShops(merchantIds: string[], period: ReportPeriod) {
    if (merchantIds.length === 0) return [];
    const previousRange = { from: period.previousFrom, to: period.previousTo };
    const [shops, byDay, byCard, reversed, previous, lastSales] = await Promise.all([
      this.repo.findShops(merchantIds),
      this.repo.salesByDay(merchantIds, period),
      this.repo.salesByCard(merchantIds, period),
      this.repo.totals(merchantIds, 'reversed', period),
      this.repo.totals(merchantIds, 'paid', previousRange),
      this.repo.lastSales(merchantIds),
    ]);

    return shops.map(({ id, name }) => {
      const ofShop = (row: { merchantId: string }) => row.merchantId === id;
      const days = new Map(byDay.filter(ofShop).map((row) => [row.day, row]));
      const rows = [...days.values()];
      const paidCount = sum(rows.map((row) => row.paidCount));
      const gross = sum(rows.map((row) => Number(row.grossRial)));
      const back = reversed.find(ofShop) ?? NO_SALES;
      const before = previous.find(ofShop) ?? NO_SALES;
      return {
        merchant_id: id,
        merchant_name: name,
        paid_count: paidCount,
        gross_rial: gross,
        fee_rial: sum(rows.map((row) => Number(row.feeRial))),
        average_rial: paidCount > 0 ? Math.round(gross / paidCount) : 0,
        previous_paid_count: before.orderCount,
        previous_gross_rial: Number(before.grossRial),
        reversed_count: back.orderCount,
        reversed_rial: Number(back.grossRial),
        last_paid_at: lastSales.find(ofShop)?.at?.toISOString() ?? null,
        by_day: period.days.map((day) => ({
          day,
          paid_count: days.get(day)?.paidCount ?? 0,
          gross_rial: Number(days.get(day)?.grossRial ?? 0),
        })),
        by_card: byCard.filter(ofShop).map((row) => ({
          bank_code: row.bankCode,
          card_number_masked: row.cardMasked,
          paid_count: row.paidCount,
          gross_rial: Number(row.grossRial),
        })),
      };
    });
  }
}
