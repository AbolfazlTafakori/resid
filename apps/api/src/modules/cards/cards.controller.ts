import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  createCardSchema,
  updateCardSchema,
  type UpdateCardSharesInput,
  updateCardSharesSchema,
} from '@resid/shared';
import type { Response } from 'express';
import { ClientIp, CurrentAdmin, Roles } from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { toCsv } from '../../common/utils/csv.util';
import { CardsQueryDto, cardsQuerySchema, CreateCardDto, UpdateCardDto } from './cards.dto';
import { CardsService } from './cards.service';

@ApiTags('admin/cards')
@ApiCookieAuth('resid_access_token')
@Controller('v1/admin/merchants/:merchantId/cards')
@UseGuards(AdminJwtGuard, RolesGuard)
export class CardsController {
  constructor(private readonly cardsService: CardsService) {}

  @Get()
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'List cards for a merchant (supports CSV export)' })
  async list(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Query(new ZodValidationPipe(cardsQuerySchema)) query: CardsQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.cardsService.list(admin, merchantId, query);
    if (query.export === 'csv') {
      const csv = toCsv(
        ['id', 'bank_code', 'card_number_masked', 'sheba', 'account_number', 'owner_name', 'status', 'created_at'],
        result.items.map((c) => [
          c.id,
          c.bank_code,
          c.card_number_masked,
          c.sheba,
          c.account_number,
          c.owner_name,
          c.status,
          c.created_at,
        ]),
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="cards.csv"');
      return csv;
    }
    return result;
  }

  @Post()
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a bank card for a merchant' })
  async create(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body(new ZodValidationPipe(createCardSchema)) body: CreateCardDto,
    @ClientIp() ip: string,
  ) {
    return this.cardsService.create(admin, merchantId, body, ip);
  }

  @Patch(':id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a bank card' })
  async update(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCardSchema)) body: UpdateCardDto,
    @ClientIp() ip: string,
  ) {
    return this.cardsService.update(admin, merchantId, id, body, ip);
  }

  @Put(':id/shares')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Choose the other shops that take payments on this card' })
  async updateShares(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCardSharesSchema)) body: UpdateCardSharesInput,
    @ClientIp() ip: string,
  ) {
    return this.cardsService.updateShares(admin, merchantId, id, body, ip);
  }

  @Delete(':id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Soft-delete a bank card' })
  async remove(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @ClientIp() ip: string,
  ) {
    return this.cardsService.remove(admin, merchantId, id, ip);
  }
}
