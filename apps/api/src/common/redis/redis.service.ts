import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import type { HeartbeatEventEntry } from '@resid/shared';
import Redis from 'ioredis';
import { AppConfigService } from '../config/app-config.service';

const TOKEN_BUCKET_LUA = `
local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local refill_per_ms = tonumber(ARGV[2])
local now_ms = tonumber(ARGV[3])
local ttl_sec = tonumber(ARGV[4])

local data = redis.call('HMGET', key, 'tokens', 'ts')
local tokens = tonumber(data[1])
local last_ts = tonumber(data[2])

if tokens == nil or last_ts == nil then
  tokens = capacity
  last_ts = now_ms
else
  local elapsed = math.max(0, now_ms - last_ts)
  tokens = math.min(capacity, tokens + elapsed * refill_per_ms)
  last_ts = now_ms
end

local allowed = 0
local retry_after = 0
if tokens >= 1 then
  tokens = tokens - 1
  allowed = 1
else
  allowed = 0
  retry_after = math.ceil((1 - tokens) / (refill_per_ms * 1000))
end

redis.call('HMSET', key, 'tokens', tostring(tokens), 'ts', tostring(last_ts))
redis.call('EXPIRE', key, ttl_sec)

return { allowed, math.floor(tokens), retry_after }
`;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const ROTATE_REFRESH_LUA = `
local fam_key = KEYS[1]
local used_key = KEYS[2]
local presented = ARGV[1]
local next_jti = ARGV[2]
local ttl_sec = tonumber(ARGV[3])

local current = redis.call('GET', fam_key)
if not current then
  if redis.call('EXISTS', used_key) == 1 then
    return 'reused'
  end
  return 'missing'
end
if current ~= presented then
  redis.call('DEL', fam_key)
  return 'reused'
end
redis.call('SET', fam_key, next_jti, 'EX', ttl_sec)
redis.call('SET', used_key, '1', 'EX', ttl_sec)
return 'ok'
`;

@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly client: Redis;
  private subscriber?: Redis;
  private readonly channelListeners = new Map<string, Set<(msg: string) => void>>();

  constructor(private readonly config: AppConfigService) {
    this.client = new Redis(config.env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
    });
    this.client.on('error', () => undefined);
  }

  createBullMqConnection(): Redis {
    const conn = new Redis(this.config.env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    });
    conn.on('error', () => undefined);
    return conn;
  }

  async ping(): Promise<string> {
    if (this.client.status === 'wait') {
      await this.client.connect();
    }
    return this.client.ping();
  }

  private async ensureConnected(): Promise<void> {
    if (this.client.status === 'wait') {
      await this.client.connect();
    }
  }

  async acquireNonce(deviceId: string, nonce: string, ttlSeconds = 360): Promise<boolean> {
    await this.ensureConnected();
    const key = `resid:nonce:${deviceId}:${nonce}`;
    const res = await this.client.set(key, '1', 'EX', ttlSeconds, 'NX');
    return res === 'OK';
  }

  /** Counts up by one per order, so orders placed at the same moment still get different cards. */
  async nextCardTurn(cardSet: string, ttlSeconds = 86_400): Promise<number> {
    await this.ensureConnected();
    const key = `resid:card-turn:${cardSet}`;
    const turn = await this.client.incr(key);
    await this.client.expire(key, ttlSeconds);
    return turn;
  }

  async getIdempotency(merchantId: string, key: string): Promise<string | null> {
    await this.ensureConnected();
    return this.client.get(`resid:idemp:${merchantId}:${key}`);
  }

  async setIdempotency(
    merchantId: string,
    key: string,
    payloadJson: string,
    ttlSeconds = 86_400,
  ): Promise<void> {
    await this.ensureConnected();
    await this.client.set(`resid:idemp:${merchantId}:${key}`, payloadJson, 'EX', ttlSeconds);
  }

  async consumeTokenBucket(bucketKey: string, limitPerMinute: number): Promise<RateLimitResult> {
    await this.ensureConnected();
    const capacity = Math.max(1, limitPerMinute);
    const refillPerMs = capacity / 60_000;
    const nowMs = Date.now();
    const res = (await this.client.eval(
      TOKEN_BUCKET_LUA,
      1,
      `resid:rl:${bucketKey}`,
      String(capacity),
      String(refillPerMs),
      String(nowMs),
      '120',
    )) as [number, number, number];

    return {
      allowed: res[0] === 1,
      remaining: res[1],
      retryAfterSeconds: res[2],
    };
  }

  async publish(channel: string, message: string): Promise<void> {
    await this.ensureConnected();
    await this.client.publish(channel, message);
  }

  async publishPaymentLinkStatus(publicId: string, status: string): Promise<void> {
    await this.publish(`resid:pl:status:${publicId}`, JSON.stringify({ status, ts: Date.now() }));
  }

  /**
   * One channel for every confirmed payment, rather than a channel per link.
   *
   * The per-link channel above exists for a web page watching the one payment in front of it. The
   * Telegram bot is the other shape: one listener that has to hear about any payment, because the
   * chats it owes an answer to are scattered across every shop. A listener that happens to be down
   * misses the push and nothing else: the customer's own «پرداخت کردم» still reads the real status,
   * and the shop is told over its webhook either way, which is retried.
   */
  async publishPaidPaymentLink(publicId: string): Promise<void> {
    await this.publish('resid:pl:paid', publicId);
  }

  async subscribePaidPaymentLink(
    listener: (publicId: string) => void,
  ): Promise<() => Promise<void>> {
    return this.subscribeChannel('resid:pl:paid', listener);
  }

  async subscribePaymentLinkStatus(
    publicId: string,
    listener: (msg: string) => void,
  ): Promise<() => Promise<void>> {
    return this.subscribeChannel(`resid:pl:status:${publicId}`, listener);
  }

  private async subscribeChannel(
    channel: string,
    listener: (msg: string) => void,
  ): Promise<() => Promise<void>> {
    if (!this.subscriber) {
      this.subscriber = this.createBullMqConnection();
      this.subscriber.on('message', (ch, msg) => {
        const handlers = this.channelListeners.get(ch);
        if (!handlers) return;
        for (const fn of [...handlers]) {
          fn(msg);
        }
      });
    }
    if (this.subscriber.status === 'wait') {
      await this.subscriber.connect();
    }
    let set = this.channelListeners.get(channel);
    const needSubscribe = !set || set.size === 0;
    if (!set) {
      set = new Set();
      this.channelListeners.set(channel, set);
    }
    set.add(listener);
    if (needSubscribe) {
      await this.subscriber.subscribe(channel);
    }
    return async () => {
      const current = this.channelListeners.get(channel);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        this.channelListeners.delete(channel);
        if (this.subscriber && this.subscriber.status === 'ready') {
          await this.subscriber.unsubscribe(channel).catch(() => undefined);
        }
      }
    };
  }

  async setDeviceQueueDepth(deviceId: string, queueDepth: number, ttlSeconds = 300): Promise<void> {
    await this.ensureConnected();
    await this.client.set(`resid:device:qdepth:${deviceId}`, String(queueDepth), 'EX', ttlSeconds);
  }

  async getDeviceQueueDepths(deviceIds: string[]): Promise<Map<string, number>> {
    const result = new Map<string, number>();
    if (deviceIds.length === 0) return result;
    await this.ensureConnected();
    const values = await this.client.mget(deviceIds.map((id) => `resid:device:qdepth:${id}`));
    deviceIds.forEach((id, index) => {
      const raw = values[index];
      if (raw !== null && raw !== undefined) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed >= 0) {
          result.set(id, parsed);
        }
      }
    });
    return result;
  }

  async recordPairingFailure(scopeKey: string, ttlSeconds = 3600): Promise<number> {
    return this.incrementFailureCounter('pair', scopeKey, ttlSeconds);
  }

  async isPairingLocked(scopeKey: string, threshold = 20): Promise<boolean> {
    return (await this.getFailureCount('pair', scopeKey)) >= threshold;
  }

  async incrementFailureCounter(
    scope: string,
    keyId: string,
    ttlSeconds = 3600,
  ): Promise<number> {
    await this.ensureConnected();
    const key = `resid:${scope}:fail:${keyId}`;
    const count = await this.client.incr(key);
    if (count === 1) {
      await this.client.expire(key, ttlSeconds);
    }
    return count;
  }

  async getFailureCount(scope: string, keyId: string): Promise<number> {
    await this.ensureConnected();
    const raw = await this.client.get(`resid:${scope}:fail:${keyId}`);
    const parsed = raw !== null ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  }

  async clearFailureCounter(scope: string, keyId: string): Promise<void> {
    await this.ensureConnected();
    await this.client.del(`resid:${scope}:fail:${keyId}`);
  }

  async consumeSingleUseKey(namespace: string, keyId: string, ttlSeconds = 960): Promise<boolean> {
    await this.ensureConnected();
    const res = await this.client.set(`resid:once:${namespace}:${keyId}`, '1', 'EX', ttlSeconds, 'NX');
    return res === 'OK';
  }

  async createRefreshFamily(familyId: string, jti: string, ttlSeconds: number): Promise<void> {
    await this.ensureConnected();
    await this.client.set(`resid:auth:fam:${familyId}`, jti, 'EX', ttlSeconds);
  }

  async rotateRefreshToken(params: {
    familyId: string;
    userId: string;
    presentedJti: string;
    nextJti: string;
    ttlSeconds: number;
  }): Promise<'ok' | 'reused' | 'missing'> {
    await this.ensureConnected();
    const status = (await this.client.eval(
      ROTATE_REFRESH_LUA,
      2,
      `resid:auth:fam:${params.familyId}`,
      `resid:auth:used:${params.presentedJti}`,
      params.presentedJti,
      params.nextJti,
      String(params.ttlSeconds),
    )) as string;
    if (status === 'reused') {
      await this.revokeAllUserSessions(params.userId);
      return 'reused';
    }
    return status === 'ok' ? 'ok' : 'missing';
  }

  async revokeRefreshFamily(familyId: string): Promise<void> {
    await this.ensureConnected();
    await this.client.del(`resid:auth:fam:${familyId}`);
  }

  async revokeAllUserSessions(userId: string, revokedAtMs = Date.now()): Promise<void> {
    await this.ensureConnected();
    await this.client.set(
      `resid:auth:revoked:${userId}`,
      String(revokedAtMs),
      'EX',
      31 * 86_400,
    );
  }

  async getUserRevokedBeforeMs(userId: string): Promise<number> {
    await this.ensureConnected();
    const raw = await this.client.get(`resid:auth:revoked:${userId}`);
    const parsed = raw !== null ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  }

  async setDeviceRecentEvents(
    deviceId: string,
    events: HeartbeatEventEntry[],
    ttlSeconds = 7 * 86_400,
  ): Promise<void> {
    await this.ensureConnected();
    const trimmed = events.slice(0, 20);
    await this.client.set(
      `resid:device:events:${deviceId}`,
      JSON.stringify(trimmed),
      'EX',
      ttlSeconds,
    );
  }

  async appendDeviceHeartbeatEvent(
    deviceId: string,
    entry: HeartbeatEventEntry,
    ttlSeconds = 7 * 86_400,
  ): Promise<void> {
    const existing = await this.getDeviceRecentEvents(deviceId);
    const merged = [entry, ...existing].slice(0, 20);
    await this.setDeviceRecentEvents(deviceId, merged, ttlSeconds);
  }

  async getDeviceRecentEvents(deviceId: string): Promise<HeartbeatEventEntry[]> {
    await this.ensureConnected();
    const raw = await this.client.get(`resid:device:events:${deviceId}`);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as HeartbeatEventEntry[];
      return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
    } catch {
      return [];
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.subscriber && this.subscriber.status !== 'wait' && this.subscriber.status !== 'end') {
      await this.subscriber.quit().catch(() => {
        this.subscriber?.disconnect();
      });
    }
    if (this.client.status !== 'wait' && this.client.status !== 'end') {
      await this.client.quit().catch(() => {
        this.client.disconnect();
      });
    }
  }
}
