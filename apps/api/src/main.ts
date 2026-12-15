import { type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AppConfigService } from './common/config/app-config.service';
import { syncCorsOriginsWithProxyPorts } from './common/config/origin-ports';
import { ProblemDetailsFilter } from './common/filters/problem-details.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { PinoLoggerService } from './common/logger/pino-logger.service';

export function buildOpenApiDocument(app: INestApplication) {
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Resid Payment Gateway API')
    .setDescription(
      'Automated card-to-card payment confirmation gateway (Rial-only integer accounting, UTC timestamps)',
    )
    .setVersion('1.0.0')
    .addApiKey({ type: 'apiKey', in: 'header', name: 'X-Api-Id' }, 'merchant-hmac')
    .addApiKey({ type: 'apiKey', in: 'header', name: 'X-Device-Id' }, 'device-hmac')
    .addCookieAuth('resid_access_token')
    .addBearerAuth({ type: 'http', scheme: 'bearer' }, 'metrics-token')
    .build();

  return SwaggerModule.createDocument(app, swaggerConfig);
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    rawBody: true,
    bufferLogs: true,
  });

  const config = app.get(AppConfigService);
  const logger = app.get(PinoLoggerService);

  const corsOrigins = syncCorsOriginsWithProxyPorts(
    config.env.CORS_ORIGIN,
    config.env.CADDY_HTTP_PORT,
    config.env.CADDY_HTTPS_PORT,
  );
  if (config.env.NODE_ENV === 'production' && corsOrigins.length === 0) {
    throw new Error('Refusing to boot in production without explicit non-wildcard CORS_ORIGIN');
  }

  app.useLogger(logger);
  app.use(
    helmet({
      contentSecurityPolicy: false,
      referrerPolicy: { policy: 'no-referrer' },
      xContentTypeOptions: true,
      hsts: { maxAge: 31_536_000, includeSubDomains: true },
    }),
  );
  app.use(cookieParser());
  app.enableCors({
    origin: corsOrigins.length > 0 ? corsOrigins : false,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Api-Id',
      'X-Device-Id',
      'X-Device-Uuid',
      'X-Timestamp',
      'X-Nonce',
      'X-Signature',
      'X-Idempotency-Key',
      'X-Metrics-Token',
      'X-Request-Id',
    ],
    credentials: true,
  });

  app.useGlobalFilters(new ProblemDetailsFilter());
  app.useGlobalInterceptors(app.get(LoggingInterceptor));
  app.enableShutdownHooks();

  if (config.env.NODE_ENV !== 'production' || process.env.EXPOSE_SWAGGER === 'true') {
    const document = buildOpenApiDocument(app);
    SwaggerModule.setup('docs', app, document);
  }

  await app.listen(config.env.PORT, '0.0.0.0');
  logger.info({ port: config.env.PORT, tenancyMode: config.env.TENANCY_MODE }, 'resid_api_started');
}

if (require.main === module) {
  void bootstrap();
}
