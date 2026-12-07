import { Global, Module } from '@nestjs/common';
import { AppConfigService } from './config/app-config.service';
import { DrizzleService } from './db/drizzle.service';
import { AdminJwtGuard } from './guards/admin-jwt.guard';
import { DeviceHmacGuard } from './guards/device-hmac.guard';
import { MerchantHmacGuard } from './guards/merchant-hmac.guard';
import { MetricsTokenGuard } from './guards/metrics-token.guard';
import { RolesGuard } from './guards/roles.guard';
import { TenancyGuard } from './guards/tenancy.guard';
import { LoggingInterceptor } from './interceptors/logging.interceptor';
import { PinoLoggerService } from './logger/pino-logger.service';
import { MetricsService } from './metrics/metrics.service';
import { RedisService } from './redis/redis.service';
import { TenancyService } from './tenancy/tenancy.service';

@Global()
@Module({
  providers: [
    AppConfigService,
    DrizzleService,
    RedisService,
    PinoLoggerService,
    MetricsService,
    TenancyService,
    LoggingInterceptor,
    MerchantHmacGuard,
    DeviceHmacGuard,
    AdminJwtGuard,
    RolesGuard,
    TenancyGuard,
    MetricsTokenGuard,
  ],
  exports: [
    AppConfigService,
    DrizzleService,
    RedisService,
    PinoLoggerService,
    MetricsService,
    TenancyService,
    LoggingInterceptor,
    MerchantHmacGuard,
    DeviceHmacGuard,
    AdminJwtGuard,
    RolesGuard,
    TenancyGuard,
    MetricsTokenGuard,
  ],
})
export class CommonModule {}
