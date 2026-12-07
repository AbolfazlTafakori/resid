import createClient from 'openapi-fetch';
import type { paths } from './api.js';

export type { paths } from './api.js';

export function createResidApiClient(baseUrl: string, headers?: Record<string, string>) {
  return createClient<paths>({
    baseUrl,
    headers,
  });
}
