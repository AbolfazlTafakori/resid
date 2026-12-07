import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MetricsTokenGuard } from '../../common/guards/metrics-token.guard';
import { HealthStatusDto, ReadyStatusDto } from './health.dto';
import { HealthService } from './health.service';

@ApiTags('health')
@Controller()
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('healthz')
  @ApiOperation({ summary: 'Liveness probe' })
  @ApiOkResponse({ type: HealthStatusDto })
  healthz(): HealthStatusDto {
    return this.healthService.liveness();
  }

  @Get('readyz')
  @ApiOperation({ summary: 'Readiness probe checking PostgreSQL and Redis' })
  @ApiOkResponse({ type: ReadyStatusDto })
  async readyz(): Promise<ReadyStatusDto> {
    return this.healthService.readiness();
  }

  @Get('metrics')
  @UseGuards(MetricsTokenGuard)
  @ApiBearerAuth('metrics-token')
  @ApiOperation({ summary: 'Prometheus metrics endpoint (protected by internal token)' })
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  metrics(): string {
    return this.healthService.getPrometheusMetrics();
  }
}
