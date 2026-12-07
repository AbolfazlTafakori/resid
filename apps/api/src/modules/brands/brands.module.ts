import { Module } from '@nestjs/common';
import { BrandsService } from './brands.service';
import { PublicBrandsController } from './public-brands.controller';

@Module({
  controllers: [PublicBrandsController],
  providers: [BrandsService],
  exports: [BrandsService],
})
export class BrandsModule {}
