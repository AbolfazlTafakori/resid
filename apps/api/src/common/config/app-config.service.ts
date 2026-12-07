import { Injectable } from '@nestjs/common';
import { type AppEnv, loadAppEnv } from './env';

@Injectable()
export class AppConfigService {
  readonly env: AppEnv;

  constructor() {
    this.env = loadAppEnv();
  }

  get isSingleTenant(): boolean {
    return this.env.TENANCY_MODE === 'single';
  }

  get previousEncryptionKeys(): string[] {
    return this.env.APP_ENCRYPTION_PREVIOUS_KEYS.split(',')
      .map((k) => k.trim())
      .filter((k) => k.length >= 16);
  }
}
