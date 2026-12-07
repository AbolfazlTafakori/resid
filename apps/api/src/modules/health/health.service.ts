import { HttpStatus, Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@resid/shared';
import { AppProblemException } from '../../common/errors/problem.exception';
import { MetricsService } from '../../common/metrics/metrics.service';
import type { HealthStatusDto, ReadyStatusDto } from './health.dto';
import { HealthRepository } from './health.repository';

@Injectable()
export class HealthService {
  constructor(
    private readonly repo: HealthRepository,
    private readonly metrics: MetricsService,
  ) {}

  liveness(): HealthStatusDto {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }

  async readiness(): Promise<ReadyStatusDto> {
    const [pgUp, redisUp] = await Promise.all([
      this.repo.checkPostgres(),
      this.repo.checkRedis(),
    ]);
    if (!pgUp || !redisUp) {
      throw new AppProblemException({
        status: HttpStatus.SERVICE_UNAVAILABLE,
        code: ERROR_CODES.CONFLICT,
        title: 'Service Unavailable',
        detail: `Dependency check failed (postgres=${pgUp ? 'up' : 'down'}, redis=${redisUp ? 'up' : 'down'})`,
      });
    }
    return {
      status: 'ready',
      postgres: 'up',
      redis: 'up',
    };
  }

  getPrometheusMetrics(): string {
    return this.metrics.toPrometheusText();
  }
}
