import { Module } from '@nestjs/common';
import { UnmatchedController } from './unmatched.controller';
import { UnmatchedRepository } from './unmatched.repository';
import { UnmatchedService } from './unmatched.service';

@Module({
  controllers: [UnmatchedController],
  providers: [UnmatchedRepository, UnmatchedService],
  exports: [UnmatchedService],
})
export class UnmatchedModule {}
