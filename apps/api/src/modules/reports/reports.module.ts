import { Module } from '@nestjs/common';
import { ReportViewerGuard } from './report-viewer.guard';
import { ReportViewersRepository } from './report-viewers.repository';
import { ReportViewersService } from './report-viewers.service';
import {
  AdminReportsController,
  AppReportsController,
  PortalReportsController,
} from './reports.controller';
import { SalesReportRepository } from './sales-report.repository';
import { SalesReportService } from './sales-report.service';

@Module({
  controllers: [AdminReportsController, PortalReportsController, AppReportsController],
  providers: [
    SalesReportRepository,
    SalesReportService,
    ReportViewersRepository,
    ReportViewersService,
    ReportViewerGuard,
  ],
})
export class ReportsModule {}
