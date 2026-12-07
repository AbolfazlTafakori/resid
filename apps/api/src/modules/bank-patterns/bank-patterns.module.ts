import { Module } from '@nestjs/common';
import { BankPatternsController } from './bank-patterns.controller';
import { BankPatternsRepository } from './bank-patterns.repository';
import { BankPatternsService } from './bank-patterns.service';

@Module({
  controllers: [BankPatternsController],
  providers: [BankPatternsRepository, BankPatternsService],
  exports: [BankPatternsService],
})
export class BankPatternsModule {}
