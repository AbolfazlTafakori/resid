import { ApiProperty } from '@nestjs/swagger';

export class HealthStatusDto {
  @ApiProperty({ example: 'ok' })
  status!: 'ok' | 'degraded';

  @ApiProperty()
  timestamp!: string;
}

export class ReadyStatusDto {
  @ApiProperty({ example: 'ready' })
  status!: 'ready' | 'not_ready';

  @ApiProperty({ example: 'up' })
  postgres!: 'up' | 'down';

  @ApiProperty({ example: 'up' })
  redis!: 'up' | 'down';
}
