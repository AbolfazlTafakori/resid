import { Injectable } from '@nestjs/common';
import { devices } from '@resid/db';
import { and, eq, isNull, lt, or } from 'drizzle-orm';
import { DrizzleService } from '../common/db/drizzle.service';
import { PinoLoggerService } from '../common/logger/pino-logger.service';
import { MetricsService } from '../common/metrics/metrics.service';

@Injectable()
export class DeviceTimeoutProcessor {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly metrics: MetricsService,
    private readonly logger: PinoLoggerService,
  ) {}

  async scanTimedOutDevices(thresholdSeconds = 180): Promise<number> {
    const cutoff = new Date(Date.now() - thresholdSeconds * 1000);
    const staleDevices = await this.drizzle.db
      .select({
        id: devices.id,
        merchantId: devices.merchantId,
        label: devices.label,
        lastHeartbeatAt: devices.lastHeartbeatAt,
      })
      .from(devices)
      .where(
        and(
          eq(devices.status, 'active'),
          or(
            lt(devices.lastHeartbeatAt, cutoff),
            and(isNull(devices.lastHeartbeatAt), lt(devices.createdAt, cutoff)),
          ),
        ),
      );

    this.metrics.setGauge('resid_devices_timed_out', staleDevices.length);
    for (const dev of staleDevices) {
      this.logger.warn('device_heartbeat_timeout', {
        merchantId: dev.merchantId,
        deviceId: dev.id,
        label: dev.label,
        lastHeartbeatAt: dev.lastHeartbeatAt?.toISOString() ?? null,
      });
    }
    return staleDevices.length;
  }
}
