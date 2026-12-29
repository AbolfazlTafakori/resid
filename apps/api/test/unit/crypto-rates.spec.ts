import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CryptoRates, nobitexRate } from '../../src/modules/payment-pages/crypto-rates';

const now = Date.now();
const valid = {
  status: 'ok',
  lastUpdate: now,
  bids: [
    ['2945600', '1231.07'],
    ['2945500', '9'],
  ],
  asks: [['2945790', '9.36']],
};

class Socket {
  static live: Socket;
  static OPEN = 1;
  readyState = 1;
  onmessage?: (e: { data: string }) => void;
  onopen?: () => void;
  onclose?: () => void;
  send = vi.fn();
  close = () => this.onclose?.();
  constructor(readonly url: string) {
    Socket.live = this;
  }
  publish(data: unknown, channel = 'public:orderbook-USDTIRT') {
    this.onmessage?.({ data: JSON.stringify({ push: { channel, pub: { data } } }) });
  }
}
let rates: CryptoRates;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  vi.stubGlobal('WebSocket', Socket);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('blocked', { status: 403 })),
  );
  rates = new CryptoRates();
});
afterEach(() => {
  rates.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('takes the top bid in rials without a toman conversion', () => {
  expect(nobitexRate(valid)).toEqual({ rate: 2945600n, timestamp: now, source: 'nobitex' });
});
it.each([
  { lastUpdate: now - 120001 },
  { lastUpdate: now + 5001 },
  { lastUpdate: Math.trunc(now / 1000) },
  { bids: [] },
  { asks: [] },
  { bids: [['3000000', '1']] },
  { bids: [['0', '1']] },
  { bids: [['500', '0']] },
  { bids: [['1.5', '2']] },
])('rejects invalid Nobitex market %j', (bad) => {
  expect(() => nobitexRate({ ...valid, ...bad })).toThrow();
});

it('uses REST v3 as an initial snapshot and coalesces concurrent quotes', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(valid)),
  );
  const [a, b] = await Promise.all([rates.read('USDT'), rates.read('USDT')]);
  expect(a.rate).toBe(2945600n);
  expect(b).toEqual(a);
  expect(fetch).toHaveBeenCalledTimes(1);
  const target = vi.mocked(fetch).mock.calls[0]?.[0];
  expect(target instanceof URL && target.href).toBe(
    'https://apiv2.nobitex.ir/v3/orderbook/USDTIRT',
  );
});
it('keeps one feed across networks when REST is blocked and ignores other symbols and older ticks', async () => {
  rates.warm('USDT');
  expect(Socket.live.url).toBe('wss://ws.nobitex.ir/connection/websocket');
  Socket.live.onopen?.();
  Socket.live.onmessage?.({ data: '{"id":1,"connect":{"ping":25}}\n{}' });
  expect(Socket.live.send).toHaveBeenCalledWith(
    JSON.stringify({ id: 2, subscribe: { channel: 'public:orderbook-USDTIRT' } }),
  );
  expect(Socket.live.send).toHaveBeenCalledWith('{}');
  const first = rates.read('USDT');
  Socket.live.publish({ ...valid, bids: [['10', '1']] }, 'public:orderbook-ETHIRT');
  Socket.live.publish(valid);
  expect((await first).rate).toBe(2945600n);
  Socket.live.publish({ ...valid, bids: [['2945599', '2']], lastUpdate: now + 1000 });
  Socket.live.publish(valid);
  expect((await rates.read('USDT')).rate).toBe(2945599n);
  expect(fetch).toHaveBeenCalledTimes(1);
});
it('reconnects on demand and never reuses a stale price during an outage', async () => {
  rates.warm('USDT');
  const old = Socket.live;
  old.publish(valid);
  old.close();
  await vi.advanceTimersByTimeAsync(5001);
  vi.setSystemTime(now + 121000);
  const pending = expect(rates.read('USDT')).rejects.toThrow('No fresh');
  expect(Socket.live).not.toBe(old);
  old.publish({ ...valid, lastUpdate: Date.now() });
  Socket.live.publish(valid);
  await vi.advanceTimersByTimeAsync(7001);
  await pending;
});
it('never silently prices GRAM as another asset', async () => {
  await expect(rates.read('GRAM')).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
});
