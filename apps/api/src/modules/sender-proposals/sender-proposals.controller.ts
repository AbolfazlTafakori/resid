import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  reviewSenderProposalSchema,
  type ReviewSenderProposalInput,
  SENDER_PROPOSAL_STATUSES,
} from '@resid/shared';
import { z } from 'zod';
import { ClientIp, CurrentAdmin, Roles } from '../../common/decorators/auth.decorators';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { SenderProposalsService } from './sender-proposals.service';

const listProposalsQuerySchema = z.object({
  status: z.enum(SENDER_PROPOSAL_STATUSES).optional(),
  merchant_id: z.uuid().optional(),
});

@ApiTags('admin/sender-proposals')
@ApiCookieAuth('resid_access_token')
@Controller('v1/admin/sender-proposals')
@UseGuards(AdminJwtGuard, RolesGuard)
export class SenderProposalsController {
  constructor(private readonly service: SenderProposalsService) {}

  @Get()
  @Roles('owner', 'admin', 'support')
  @ApiOperation({ summary: 'List merchant SMS sender-whitelist proposals pending owner review' })
  async list(
    @Query(new ZodValidationPipe(listProposalsQuerySchema))
    query: z.infer<typeof listProposalsQuerySchema>,
  ) {
    return this.service.listProposals({
      ...(query.merchant_id ? { merchantId: query.merchant_id } : {}),
      ...(query.status ? { status: query.status } : {}),
    });
  }

  @Post(':id/review')
  @HttpCode(HttpStatus.OK)
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Approve or reject a merchant sender-whitelist proposal' })
  async review(
    @CurrentAdmin() admin: AdminAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(reviewSenderProposalSchema)) body: ReviewSenderProposalInput,
    @ClientIp() ip: string,
  ) {
    return this.service.reviewProposal(id, admin.userId, body, ip);
  }
}
