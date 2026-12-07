import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  addBankPatternSampleSchema,
  createBankPackageSchema,
  createBankPatternSchema,
  createBankSenderSchema,
  testBankPatternSchema,
  updateBankPackageSchema,
  updateBankPatternSchema,
} from '@resid/shared';
import type { Response } from 'express';
import { ClientIp, CurrentAdmin, Roles } from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { toCsv } from '../../common/utils/csv.util';
import {
  AddBankPatternSampleDto,
  BankPatternsQueryDto,
  bankPatternsQuerySchema,
  CreateBankPatternDto,
  CreateBankSenderDto,
  TestBankPatternDto,
  UpdateBankPatternDto,
} from './bank-patterns.dto';
import { BankPatternsService } from './bank-patterns.service';

@ApiTags('admin/bank-patterns')
@ApiCookieAuth('resid_access_token')
@Controller('v1/admin')
@UseGuards(AdminJwtGuard, RolesGuard)
export class BankPatternsController {
  constructor(private readonly service: BankPatternsService) {}

  @Get('bank-patterns')
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'List bank regex parser patterns (supports CSV export)' })
  async list(
    @Query(new ZodValidationPipe(bankPatternsQuerySchema)) query: BankPatternsQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.service.list(query);
    if (query.export === 'csv') {
      const csv = toCsv(
        ['id', 'bank_code', 'priority', 'active', 'version', 'regex'],
        result.items.map((p) => [p.id, p.bank_code, p.priority, p.active, p.version, p.regex]),
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="bank-patterns.csv"');
      return csv;
    }
    return result;
  }

  @Post('bank-patterns')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a new bank SMS/notification parser pattern' })
  async create(
    @CurrentAdmin() admin: AdminAuthContext,
    @Body(new ZodValidationPipe(createBankPatternSchema)) body: CreateBankPatternDto,
    @ClientIp() ip: string,
  ) {
    return this.service.create(admin, body, ip);
  }

  @Patch('bank-patterns/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a bank pattern (auto-increments version and hot-reloads)' })
  async update(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateBankPatternSchema)) body: UpdateBankPatternDto,
    @ClientIp() ip: string,
  ) {
    return this.service.update(admin, id, body, ip);
  }

  @Delete('bank-patterns/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Delete a bank pattern and hot-reload cache' })
  async remove(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.service.remove(admin, id, ip);
  }

  @Post('bank-patterns/test')
  @HttpCode(HttpStatus.OK)
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'Test a regex + field extraction config against sample SMS text' })
  test(@Body(new ZodValidationPipe(testBankPatternSchema)) body: TestBankPatternDto) {
    return this.service.testPattern(body);
  }

  @Post('bank-patterns/:id/samples')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Append a verified SMS/notification sample to a bank pattern' })
  addSample(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(addBankPatternSampleSchema)) body: AddBankPatternSampleDto,
    @ClientIp() ip: string,
  ) {
    return this.service.addVerifiedSample(admin, id, body.sample_text, ip);
  }

  @Post('bank-patterns/reload')
  @HttpCode(HttpStatus.OK)
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Force hot-reload active bank patterns and senders cache' })
  async reload() {
    return this.service.reloadCache();
  }

  @Get('bank-senders')
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'List registered bank SMS senders' })
  async listSenders() {
    return this.service.listSenders();
  }

  @Post('bank-senders')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Add a bank SMS sender mapping' })
  async addSender(
    @CurrentAdmin() admin: AdminAuthContext,
    @Body(new ZodValidationPipe(createBankSenderSchema)) body: CreateBankSenderDto,
    @ClientIp() ip: string,
  ) {
    return this.service.addSender(admin, body, ip);
  }

  @Delete('bank-senders/:bankCode/:sender')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Delete a bank SMS sender mapping' })
  async deleteSender(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('bankCode') bankCode: string,
    @Param('sender') sender: string,
    @ClientIp() ip: string,
  ) {
    return this.service.deleteSender(admin, bankCode, sender, ip);
  }

  @Get('bank-packages')
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'List allowed bank Android app notification packages' })
  async listPackages() {
    return this.service.listPackages();
  }

  @Post('bank-packages')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Add or update a bank Android notification package' })
  async upsertPackage(
    @CurrentAdmin() admin: AdminAuthContext,
    @Body(new ZodValidationPipe(createBankPackageSchema)) body: Record<string, unknown>,
    @ClientIp() ip: string,
  ) {
    return this.service.upsertPackage(
      admin,
      createBankPackageSchema.parse(body),
      ip,
    );
  }

  @Patch('bank-packages/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Toggle or edit an allowed bank Android package' })
  async updatePackage(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateBankPackageSchema)) body: Record<string, unknown>,
    @ClientIp() ip: string,
  ) {
    return this.service.updatePackage(admin, id, updateBankPackageSchema.parse(body), ip);
  }

  @Delete('bank-packages/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Delete a bank Android package entry' })
  async deletePackage(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.service.deletePackage(admin, id, ip);
  }
}
