import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { createDb, createDbPool, type ResidDatabase } from '@resid/db';
import type { Pool } from 'pg';
import { AppConfigService } from '../config/app-config.service';

@Injectable()
export class DrizzleService implements OnModuleDestroy {
  readonly pool: Pool;
  readonly db: ResidDatabase;

  constructor(config: AppConfigService) {
    this.pool = createDbPool(config.env.DATABASE_URL);
    this.db = createDb(this.pool);
  }

  async ping(): Promise<void> {
    await this.pool.query('SELECT 1');
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
