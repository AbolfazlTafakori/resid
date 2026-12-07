import { Injectable } from '@nestjs/common';
import { DrizzleService } from '../../common/db/drizzle.service';
import { RedisService } from '../../common/redis/redis.service';

@Injectable()
export class HealthRepository {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly redis: RedisService,
  ) {}

  async checkPostgres(): Promise<boolean> {
    try {
      await this.drizzle.ping();
      return true;
    } catch {
      return false;
    }
  }

  async checkRedis(): Promise<boolean> {
    try {
      const pong = await this.redis.ping();
      return pong === 'PONG';
    } catch {
      return false;
    }
  }
}
