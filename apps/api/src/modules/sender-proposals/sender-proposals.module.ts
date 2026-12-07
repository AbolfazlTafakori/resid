import { Module } from '@nestjs/common';
import { BankPatternsModule } from '../bank-patterns/bank-patterns.module';
import { SenderProposalsController } from './sender-proposals.controller';
import { SenderProposalsService } from './sender-proposals.service';

@Module({
  imports: [BankPatternsModule],
  controllers: [SenderProposalsController],
  providers: [SenderProposalsService],
  exports: [SenderProposalsService],
})
export class SenderProposalsModule {}
