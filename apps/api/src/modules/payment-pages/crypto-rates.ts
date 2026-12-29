import { z } from 'zod';
import { type Asset } from './crypto-policy';

export type Rate = { rate: bigint; timestamp: number; source: 'nobitex' | 'custom' };
const ttl = 120_000;
const fresh = (ms: number) => ms >= Date.now() - ttl && ms <= Date.now() + 5000;
const timestamp = z
  .union([z.number(), z.string().regex(/^\d{13}$/)])
  .transform(Number)
  .pipe(z.number().int().positive());
const price = z.string().regex(/^[1-9]\d{0,15}$/);
const level = z.tuple([
  price,
  z
    .string()
    .regex(/^\d+(?:\.\d+)?$/)
    .refine((v) => Number(v) > 0),
]);
const book = z.object({
  lastUpdate: timestamp,
  bids: z.array(level).min(1),
  asks: z.array(level).min(1),
});
const frame = z.object({
  connect: z.object({}).optional(),
  push: z
    .object({ channel: z.string().optional(), pub: z.object({ data: z.unknown() }).optional() })
    .optional(),
  error: z.unknown().optional(),
});

export function nobitexRate(raw: unknown): Rate {
  const b = book.parse(raw);
  const rate = BigInt(b.bids[0]?.[0] ?? 0);
  const ask = BigInt(b.asks[0]?.[0] ?? 0);
  // Nobitex IRT order books quote whole rials. Use the highest buying price.
  if (!fresh(b.lastUpdate) || rate <= 0n || rate > BigInt(Number.MAX_SAFE_INTEGER) || rate >= ask)
    throw new Error('Invalid or stale Nobitex market');
  return { rate, timestamp: b.lastUpdate, source: 'nobitex' };
}

async function getJson(url: URL): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'Resid/1.0' },
    redirect: 'error',
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error('Rate provider unavailable');
  return response.json();
}
async function customRate(asset: Asset, feed: string): Promise<Rate> {
  const url = new URL(feed);
  if (url.protocol !== 'https:') throw new Error('HTTPS required');
  url.searchParams.set('asset', asset);
  const data = z
    .object({
      asset: z.literal(asset),
      rate_rial: z.number().int().positive(),
      timestamp_ms: z.number().int(),
    })
    .parse(await getJson(url));
  if (!fresh(data.timestamp_ms)) throw new Error('Stale rate');
  return { rate: BigInt(data.rate_rial), timestamp: data.timestamp_ms, source: 'custom' };
}

async function snapshot(asset: Asset) {
  const raw = await getJson(new URL('https://apiv2.nobitex.ir/v3/orderbook/' + asset + 'IRT'));
  z.object({ status: z.literal('ok') }).parse(raw);
  return nobitexRate(raw);
}

const channel = (asset: Asset) => 'public:orderbook-' + asset + 'IRT';

// One public connection per API process, shared by all merchants and networks.
export class CryptoRates {
  private socket?: WebSocket;
  private connected = false;
  private reconnect?: NodeJS.Timeout;
  private nextId = 2;
  private idle?: NodeJS.Timeout;
  private heartbeat?: NodeJS.Timeout;
  private readonly symbols = new Map<string, Asset>();
  private readonly latest = new Map<Asset, Rate>();
  private readonly pending = new Map<Asset, Promise<Rate>>();
  private readonly waiting = new Map<Asset, (r: Rate) => void>();
  private readonly retryAfter = new Map<Asset, number>();
  constructor(private readonly feed?: string) {}
  close() {
    clearTimeout(this.idle);
    clearTimeout(this.reconnect);
    this.reconnect = undefined;
    clearTimeout(this.heartbeat);
    const socket = this.socket;
    this.socket = undefined;
    this.connected = false;
    socket?.close();
    this.symbols.clear();
    this.latest.clear();
  }
  private subscribe(socket: WebSocket, key: string) {
    socket.send(JSON.stringify({ id: this.nextId++, subscribe: { channel: key } }));
  }
  private monitor(socket: WebSocket) {
    clearTimeout(this.heartbeat);
    this.heartbeat = setTimeout(() => {
      if (this.socket === socket) socket.close();
    }, 55_000);
    this.heartbeat.unref();
  }
  private start() {
    const socket = new WebSocket('wss://ws.nobitex.ir/connection/websocket');
    this.socket = socket;
    this.monitor(socket);
    socket.onopen = () =>
      socket.send(JSON.stringify({ id: 1, connect: { name: 'Resid', version: '1.0' } }));
    socket.onmessage = (event) => {
      if (this.socket !== socket || typeof event.data !== 'string') return;
      this.monitor(socket);
      try {
        for (const line of event.data.split('\n').filter(Boolean)) this.handle(socket, line);
      } catch {
        socket.close();
      }
    };
    socket.onerror = () => socket.close();
    socket.onclose = () => {
      if (this.socket !== socket) return;
      clearTimeout(this.heartbeat);
      this.socket = undefined;
      this.connected = false;
      this.retryConnection();
    };
  }
  private retryConnection() {
    if (this.reconnect) return;
    this.reconnect = setTimeout(() => {
      this.reconnect = undefined;
      if (!this.socket && this.symbols.size) this.tryConnect();
    }, 5000);
    this.reconnect.unref();
  }
  private tryConnect() {
    try {
      this.start();
    } catch {
      this.retryConnection();
    }
  }
  private handle(socket: WebSocket, line: string) {
    const raw: unknown = JSON.parse(line);
    if (line.trim() === '{}') {
      socket.send('{}');
      return;
    }
    const msg = frame.parse(raw);
    if (msg.error) {
      socket.close();
      return;
    }
    if (msg.connect) {
      this.connected = true;
      for (const key of this.symbols.keys()) this.subscribe(socket, key);
      return;
    }
    const asset = this.symbols.get(msg.push?.channel ?? '');
    if (!asset || !msg.push?.pub) return;
    try {
      this.remember(asset, nobitexRate(msg.push.pub.data));
    } catch {
      this.latest.delete(asset);
    }
  }
  private remember(asset: Asset, r: Rate) {
    const last = this.latest.get(asset);
    if (last && last.timestamp > r.timestamp && fresh(last.timestamp)) return;
    this.latest.set(asset, r);
    this.waiting.get(asset)?.(r);
  }
  warm(asset: Asset) {
    if (this.feed || asset === 'GRAM') return;
    clearTimeout(this.idle);
    this.idle = setTimeout(() => this.close(), 300_000);
    this.idle.unref();
    const key = channel(asset);
    const known = this.symbols.has(key);
    this.symbols.set(key, asset);
    if (this.reconnect || typeof WebSocket === 'undefined') return;
    if (!this.socket) this.tryConnect();
    else if (!known && this.connected && this.socket.readyState === WebSocket.OPEN)
      this.subscribe(this.socket, key);
  }
  async read(asset: Asset): Promise<Rate> {
    if (!this.feed && asset === 'GRAM') throw new Error('GRAM requires a dedicated price feed');
    this.warm(asset);
    const cached = this.latest.get(asset);
    if (
      cached &&
      fresh(cached.timestamp) &&
      (this.connected || Date.now() - cached.timestamp < 10_000)
    )
      return cached;
    const existing = this.pending.get(asset);
    if (existing) return existing;
    const request = this.feed ? customRate(asset, this.feed) : this.firstPrice(asset);
    this.pending.set(asset, request);
    try {
      return await request;
    } finally {
      this.pending.delete(asset);
    }
  }
  private async firstPrice(asset: Asset): Promise<Rate> {
    let timer: NodeJS.Timeout | undefined;
    const result = new Promise<Rate>((resolve, reject) => {
      this.waiting.set(asset, resolve);
      timer = setTimeout(() => reject(new Error('No fresh Nobitex price')), 7000);
    });
    if (Date.now() >= (this.retryAfter.get(asset) ?? 0)) {
      this.retryAfter.set(asset, Date.now() + 10_000);
      // A blocked or slow REST endpoint must not prevent a live publication.
      void snapshot(asset)
        .then((r) => this.remember(asset, r))
        .catch(() => undefined);
    }
    try {
      return await result;
    } finally {
      clearTimeout(timer);
      this.waiting.delete(asset);
    }
  }
}
