import fs from 'node:fs/promises';
import path from 'node:path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { buildOpenApiDocument } from './main';

async function exportOpenApi(): Promise<void> {
  process.env.RUN_WORKERS = 'false';
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn'],
    abortOnError: false,
  });
  await app.init();

  const document = buildOpenApiDocument(app);
  const outputPath = path.resolve(__dirname, '../../../packages/shared/openapi.json');
  await fs.writeFile(outputPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
  console.log(`Exported OpenAPI spec to ${outputPath}`);
  await app.close();
}

exportOpenApi().catch((err: unknown) => {
  console.error('Failed to export OpenAPI document:', err);
  process.exit(1);
});
