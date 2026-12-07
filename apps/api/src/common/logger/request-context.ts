import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContextStore {
  requestId: string;
  ip?: string;
  userAgent?: string;
  merchantId?: string;
  orderId?: string;
  deviceId?: string;
  userId?: string;
}

const storage = new AsyncLocalStorage<RequestContextStore>();

export function runWithRequestContext<T>(
  store: RequestContextStore,
  fn: () => T,
): T {
  return storage.run(store, fn);
}

export function getRequestContext(): RequestContextStore | undefined {
  return storage.getStore();
}

export function patchRequestContext(patch: Partial<RequestContextStore>): void {
  const store = storage.getStore();
  if (store) {
    Object.assign(store, patch);
  }
}
