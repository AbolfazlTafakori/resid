import { afterEach, expect, it, vi } from 'vitest';
import bs58check from 'bs58check';
import {
  atomicQuote,
  chooseSlot,
  displayAmount,
  readWallets,
} from '../../src/modules/payment-pages/crypto-policy';
import { confirmed, type Deposit } from '../../src/modules/payment-pages/crypto-chain';
import { CryptoRates } from '../../src/modules/payment-pages/crypto-rates';
import { CryptoService } from '../../src/modules/payment-pages/crypto.service';

const merchant = 'e99f08dd-40af-4e8d-a629-8b5a568cc28b';
const addresses = ['1', '2', '3', '4'].map((x) => '0x' + x.repeat(40));
const wallet = { merchant, asset: 'ETH', addresses };
const hash = 'f'.repeat(64);
const now = 1700000000;
const d: Deposit = {
  asset: 'BTC',
  address: 'test',
  amount_atomic: '12000',
  created_at: new Date((now - 1) * 1000),
  expires_at: new Date((now + 1) * 1000),
};
afterEach(() => {
  vi.unstubAllGlobals();
});
function mock(body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(body)),
  );
}
it('keeps destination pools distinct and rejects accidental reuse', () => {
  expect(readWallets('')).toEqual([]);
  const [legacy] = readWallets(JSON.stringify([wallet]));
  expect(legacy?.addresses).toEqual({
    iran: addresses.slice(0, 2),
    international: addresses.slice(2),
  });
  for (let i = 0; i < 32; i++) {
    expect(chooseSlot(['single'])).toBe(0);
    expect([0, 1, 2]).toContain(chooseSlot(addresses.slice(1)));
  }
  expect(() =>
    readWallets(JSON.stringify([{ ...wallet, addresses: addresses.map(() => addresses[0]) }])),
  ).toThrow();
  expect(() =>
    readWallets(
      JSON.stringify([wallet, { ...wallet, asset: 'BNB', addresses: [...addresses].reverse() }]),
    ),
  ).toThrow();
  expect(() => readWallets(JSON.stringify([{ ...wallet, asset: 'GRAM' }]))).toThrow();
});
it('rounds up in integer units and refuses excessive rounding', () => {
  expect(atomicQuote(1000000n, 1000000n, 'USDT', 1)).toBe(1000001n);
  expect(atomicQuote(1n, 100000000000n, 'BTC', 0)).toBeNull();
  expect(displayAmount('1000001000000000000', 18)).toBe('1.000001');
  expect(displayAmount('1', 8)).toBe('0.00000001');
});
it('rejects a stale feed and checks asset identity', async () => {
  const rate = { asset: 'TRX', rate_rial: 500000, timestamp_ms: Date.now() };
  mock(rate);
  const fetchRialRate = async (asset: 'BTC' | 'TRX', feed: string) =>
    (await new CryptoRates(feed).read(asset)).rate;
  expect(await fetchRialRate('TRX', 'https://example.org')).toBe(500000n);
  await expect(fetchRialRate('BTC', 'https://example.org')).rejects.toThrow();
  mock({ ...rate, timestamp_ms: 0 });
  await expect(fetchRialRate('TRX', 'https://example.org')).rejects.toThrow();
});
it.each(['BTC', 'DOGE'] as const)('checks %s finality, amount and time', async (asset) => {
  const tx = {
    hash,
    confirmed: new Date(now * 1000).toISOString(),
    double_spend: false,
    confirmations: 12,
    inputs: [{ addresses: ['sender'] }],
    outputs: [{ addresses: ['test'], value: 12000 }],
  };
  mock(tx);
  expect(await confirmed({ ...d, asset }, hash)).toBe(true);
  expect(await confirmed({ ...d, asset, amount_atomic: '1' }, hash)).toBe(false);
  expect(await confirmed({ ...d, asset, expires_at: new Date(0) }, hash)).toBe(false);
  mock({ ...tx, confirmations: 1 });
  expect(await confirmed({ ...d, asset }, hash)).toBe(false);
});
it.each(['BTC', 'DOGE'] as const)(
  'checks the complete %s payment, ignoring change',
  async (asset) => {
    const row = { ...d, asset };
    const pay = (values: number[], input = 'sender', vout = values.length + 1) => {
      mock({
        hash,
        confirmed: new Date(now * 1000).toISOString(),
        double_spend: false,
        confirmations: 12,
        vout_sz: vout,
        inputs: [{ addresses: [input] }],
        outputs: [
          ...values.map((value) => ({ addresses: [d.address], value })),
          { addresses: ['change'], value: 4000 },
        ],
      });
      return confirmed(row, hash);
    };
    expect(await pay([12000], 'sender', 3)).toBe(false);
    expect(await pay([12000, 12000])).toBe(false);
    expect(await pay([4000, 8000])).toBe(true);
    expect(await pay([12000], d.address)).toBe(false);
  },
);
it.each(['ETH', 'BNB'] as const)(
  'checks %s native transfers against the canonical block',
  async (asset) => {
    const blockHash = '0x12';
    const data: Record<string, unknown> = {
      eth_chainId: asset === 'ETH' ? '0x1' : '0x38',
      eth_getTransactionByHash: {
        hash: '0x' + hash,
        from: addresses[1],
        to: addresses[0],
        value: '0x2ee0',
        blockHash,
        blockNumber: '0x1',
      },
      eth_getTransactionReceipt: { transactionHash: '0x' + hash, status: '0x1', blockHash },
      eth_blockNumber: '0x60',
      eth_getBlockByNumber: { hash: blockHash, timestamp: '0x' + now.toString(16) },
    };
    vi.stubGlobal('fetch', async (_: string, options: { body: string }) =>
      Response.json({ result: data[(JSON.parse(options.body) as { method: string }).method] }),
    );
    const row = { ...d, asset, address: addresses[0]! };
    expect(await confirmed(row, hash)).toBe(true);
    const tx = data.eth_getTransactionByHash as { from: string };
    tx.from = row.address;
    expect(await confirmed(row, hash)).toBe(false);
    tx.from = addresses[1]!;
    data.eth_getBlockByNumber = { hash: '0xff', timestamp: '0x' + now.toString(16) };
    expect(await confirmed(row, hash)).toBe(false);
    data.eth_getBlockByNumber = { hash: blockHash, timestamp: '0x' + now.toString(16) };
    data.eth_blockNumber = '0x2';
    expect(await confirmed(row, hash)).toBe(false);
  },
);
it('distinguishes a provider error from a not-yet-mined deposit without writing either', async () => {
  const query = vi
    .fn()
    .mockResolvedValue({ rows: [{ ...d, asset: 'ETH', address: addresses[0], txid: null }] });
  const service = new CryptoService(
    { pool: { query } } as never,
    {} as never,
    { env: { CRYPTO_WALLETS: '' } } as never,
    {} as never,
  );
  const input = { id: merchant, txid: hash };
  mock({ jsonrpc: '2.0', id: 1, error: { code: -32000, message: 'temporary outage' } });
  await expect(service.claim('page', input)).rejects.toMatchObject({ status: 503 });
  mock({ jsonrpc: '2.0', id: 1, result: null });
  await expect(service.claim('page', input)).resolves.toEqual({ status: 'unconfirmed' });
  expect(query).toHaveBeenCalledTimes(2);
});
it('only matches USDT emitted by the TRON mainnet token', async () => {
  const row: Deposit = {
    ...d,
    asset: 'USDT',
    address: bs58check.encode(Buffer.from('41' + '11'.repeat(20), 'hex')),
  };
  const log = {
    address: 'a614f803b6fd780986a42c78ec9c7f77e6ded13c',
    topics: [
      'ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
      '2'.repeat(40).padStart(64, '0'),
      '1'.repeat(40).padStart(64, '0'),
    ],
    data: '2ee0'.padStart(64, '0'),
  };
  const info = { id: hash, blockTimeStamp: now * 1000, receipt: { result: 'SUCCESS' }, log: [log] };
  mock(info);
  expect(await confirmed(row, hash)).toBe(true);
  mock({ ...info, log: [{ ...log, topics: [log.topics[0], '', log.topics[2]] }] });
  expect(await confirmed(row, hash)).toBe(false);
  mock({ ...info, log: [log, log] });
  expect(await confirmed(row, hash)).toBe(false);
  mock({
    ...info,
    log: [4000, 8000].map((value) => ({ ...log, data: value.toString(16).padStart(64, '0') })),
  });
  expect(await confirmed(row, hash)).toBe(true);
  mock({ ...info, log: [log, { ...log, topics: [log.topics[0], log.topics[2], log.topics[1]] }] });
  expect(await confirmed(row, hash)).toBe(false);
  mock({ ...info, log: [{ ...log, address: 'wrong' }] });
  expect(await confirmed(row, hash)).toBe(false);
});
it('matches only the configured GRAM master', async () => {
  const row: Deposit = { ...d, asset: 'GRAM', token_master: '0:master' };
  mock({
    jetton_transfers: [
      {
        transaction_hash: Buffer.from(hash, 'hex').toString('base64'),
        transaction_now: now,
        transaction_aborted: false,
        source: 'sender',
        destination: 'test',
        jetton_master: '0:master',
        amount: '12000',
      },
    ],
  });
  expect(await confirmed(row, hash)).toBe(true);
  expect(await confirmed({ ...row, token_master: '0:other' }, hash)).toBe(false);
});
it('requires a confirmed match and keeps source separate from review', async () => {
  const query = vi
    .fn()
    .mockResolvedValueOnce({ rows: [{ ...d, txid: null }] })
    .mockResolvedValueOnce({ rowCount: 1 });
  const service = new CryptoService(
    { pool: { query } } as never,
    {} as never,
    { env: { CRYPTO_WALLETS: '' } } as never,
    {} as never,
  );
  mock({
    hash,
    confirmed: new Date(now * 1000).toISOString(),
    double_spend: false,
    confirmations: 12,
    inputs: [{ addresses: ['sender'] }],
    outputs: [{ addresses: ['test'], value: 12000 }],
  });
  expect(await service.claim('page', { id: merchant, txid: hash, status: 'approved' })).toEqual({
    status: 'review',
  });
  expect(query.mock.calls[1]?.[1]).toEqual([hash, merchant]);
});

it('matches only successful TRX native transfers to the quoted address', async () => {
  const to = '41' + '22'.repeat(20);
  const tx = {
    txID: hash,
    ret: [{ contractRet: 'SUCCESS' }],
    raw_data: {
      contract: [
        {
          type: 'TransferContract',
          parameter: {
            value: { owner_address: '41' + '33'.repeat(20), to_address: to, amount: 12000 },
          },
        },
      ],
    },
  };
  vi.stubGlobal('fetch', async (url: string) =>
    Response.json(
      url.endsWith('gettransactionbyid')
        ? tx
        : { id: hash, receipt: {}, blockTimeStamp: now * 1000 },
    ),
  );
  const row: Deposit = { ...d, asset: 'TRX', address: bs58check.encode(Buffer.from(to, 'hex')) };
  expect(await confirmed(row, hash)).toBe(true);
  expect(await confirmed({ ...row, amount_atomic: '12001' }, hash)).toBe(false);
  tx.raw_data.contract[0]!.parameter.value.owner_address = to;
  expect(await confirmed(row, hash)).toBe(false);
});
it('checks native TON destination and message amount', async () => {
  const row: Deposit = { ...d, asset: 'TON' };
  mock({
    transactions: [
      {
        account: d.address,
        hash: Buffer.from(hash, 'hex').toString('base64'),
        now,
        mc_block_seqno: 11,
        description: { aborted: false },
        in_msg: { source: 'sender', destination: d.address, value: '12000', bounced: false },
      },
    ],
  });
  expect(await confirmed(row, hash)).toBe(true);
  expect(await confirmed({ ...row, address: 'other' }, hash)).toBe(false);
});

it('rejects transfers back to the same TON or GRAM wallet', async () => {
  const base64 = Buffer.from(hash, 'hex').toString('base64');
  mock({
    transactions: [
      {
        account: d.address,
        hash: base64,
        now,
        mc_block_seqno: 11,
        description: { aborted: false },
        in_msg: {
          source: d.address,
          destination: d.address,
          value: d.amount_atomic,
          bounced: false,
        },
      },
    ],
  });
  expect(await confirmed({ ...d, asset: 'TON' }, hash)).toBe(false);
  mock({
    jetton_transfers: [
      {
        transaction_hash: base64,
        transaction_now: now,
        transaction_aborted: false,
        source: d.address,
        destination: d.address,
        jetton_master: '0:master',
        amount: d.amount_atomic,
      },
    ],
  });
  expect(await confirmed({ ...d, asset: 'GRAM', token_master: '0:master' }, hash)).toBe(false);
});
it('filters checkout options and rejects quotes for disabled sources before requesting a rate', async () => {
  const query = vi
    .fn()
    .mockResolvedValue({ rows: [{ allowed: { iran: [], international: ['ETH'] } }] });
  const pages = {
    findByPublicId: async () => ({ active: true, cryptoApprovedBy: 'owner', merchantId: merchant }),
    findFeePercent: vi.fn(),
  };
  const service = new CryptoService(
    { pool: { query } } as never,
    pages as never,
    { env: { CRYPTO_WALLETS: JSON.stringify([wallet]) } } as never,
    {} as never,
  );
  expect(await service.options('page')).toEqual([
    { asset: 'ETH', network: 'Ethereum', sources: ['international'] },
  ]);
  await expect(
    service.quote('page', { source: 'iran', asset: 'ETH', amount_rial: 500000 }),
  ).rejects.toMatchObject({ status: 400 });
  expect(pages.findFeePercent).not.toHaveBeenCalled();
  await expect(
    service.saveSettings(merchant, 'user', { iran: ['BTC'], international: [] }),
  ).rejects.toMatchObject({ status: 400 });
  query.mockResolvedValue({ rows: [{ allowed: { iran: [], international: [] } }] });
  expect(await service.options('page')).toEqual([]);
});

it('separates USDT wallets and merchant policy by network, preserving old USDT settings', async () => {
  const trc = {
    merchant,
    asset: 'USDT',
    addresses: [1, 2, 3, 4].map((n) =>
      bs58check.encode(Buffer.from([65, ...Array<number>(20).fill(n)])),
    ),
  };
  const erc = { merchant, asset: 'USDT', network: 'ERC20', addresses };
  const bep = {
    ...erc,
    network: 'BEP20',
    addresses: ['5', '6', '7', '8'].map((x) => '0x' + x.repeat(40)),
  };
  const duplicate = ['a', '2', 'A', '4'].map((digit) => '0x' + digit.repeat(40));
  expect(() => readWallets(JSON.stringify([{ ...erc, addresses: duplicate }]))).toThrow();
  const query = vi.fn().mockResolvedValue({
    rows: [{ allowed: { iran: ['USDT', 'USDT:ERC20', 'USDT:BEP20'], international: ['USDT'] } }],
  });
  const pages = {
    findByPublicId: async () => ({
      active: true,
      cryptoApprovedBy: 'owner',
      id: merchant,
      merchantId: merchant,
      minAmountRial: 1n,
      maxAmountRial: null,
    }),
    findFeePercent: async () => '0.00',
  };
  const service = new CryptoService(
    { pool: { query } } as never,
    pages as never,
    {
      env: {
        CRYPTO_WALLETS: JSON.stringify([trc, erc, bep]),
        CRYPTO_RATE_URL: 'https://example.org',
      },
    } as never,
    {} as never,
  );
  expect(await service.options('demo')).toEqual([
    { asset: 'USDT', network: 'TRC20', sources: ['iran', 'international'] },
    { asset: 'USDT', network: 'ERC20', sources: ['iran'] },
    { asset: 'USDT', network: 'BEP20', sources: ['iran'] },
  ]);
  const body = { asset: 'USDT', amount_rial: 5000000, source: 'iran' };
  await expect(service.quote('demo', body)).rejects.toMatchObject({ status: 400 });
  await expect(
    service.quote('demo', { ...body, network: 'ERC20', source: 'international' }),
  ).rejects.toMatchObject({ status: 400 });
  await expect(
    service.quote('demo', { ...body, network: 'BEP20', source: 'international' }),
  ).rejects.toMatchObject({ status: 400 });
  await expect(service.quote('demo', { ...body, network: 'unsupported' })).rejects.toMatchObject({
    status: 400,
  });
  expect(() => readWallets(JSON.stringify([{ ...erc, addresses: trc.addresses }]))).toThrow();
  expect(() => readWallets(JSON.stringify([{ ...bep, addresses: trc.addresses }]))).toThrow();
  expect(() => readWallets(JSON.stringify([{ ...bep, decimals: 6 }]))).toThrow();
  expect(() => readWallets(JSON.stringify([bep, bep]))).toThrow();
  expect(() => readWallets(JSON.stringify([erc, { ...bep, addresses }]))).not.toThrow();
  expect(() => readWallets(JSON.stringify([trc, { ...trc, network: 'TRC20' }]))).toThrow();
  mock({ asset: 'USDT', rate_rial: 1000000, timestamp_ms: Date.now() });
  await expect(
    service.previewRate('demo', { asset: 'USDT', source: 'iran' }),
  ).resolves.toMatchObject({ asset: 'USDT', provider: 'custom', rate_rial: '1000000' });
  await expect(service.previewRate('demo', { asset: 'ETH', source: 'iran' })).rejects.toMatchObject(
    { status: 404 },
  );
  expect(query.mock.calls.every((call) => String(call[0]).startsWith('SELECT'))).toBe(true);
  for (const [network, targets, decimals] of [
    ['ERC20', erc.addresses, 6],
    ['TRC20', trc.addresses, 6],
    ['BEP20', bep.addresses, 18],
  ] as const) {
    const result = await service.quote('demo', { ...body, network });
    expect(result.network).toBe(network);
    expect(targets.slice(0, 2)).toContain(result.address);
    expect(result.amount).toBe('5');
    const values = query.mock.calls.at(-1)?.[1] as unknown[];
    expect(values.slice(5, 9)).toEqual([
      network,
      result.address,
      '5' + '0'.repeat(decimals),
      decimals,
    ]);
    expect(values[13]).toBe(network === 'TRC20' ? 'USDT' : 'USDT:' + network);
  }
});
it.each([
  ['ERC20', '0x1', 'ethereum', '0xdac17f958d2ee523a2206206994597c13d831ec7', 64, 6],
  ['BEP20', '0x38', 'bsc', '0x55d398326f99059ff775485246999027b3197955', 20, 18],
] as const)(
  'matches only %s USDT on the expected chain',
  async (network, chain, rpc, contract, confirmations, decimals) => {
    const amount = 5n * 10n ** BigInt(decimals);
    const address = '0x' + '11'.repeat(20);
    const txHash = '0x' + hash;
    const blockHash = '0xab';
    const event = {
      address: contract as string,
      topics: [
        '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
        '0x' + '22'.repeat(20).padStart(64, '0'),
        '0x' + '11'.repeat(20).padStart(64, '0'),
      ],
      data: '0x' + amount.toString(16).padStart(64, '0'),
    };
    const data: Record<string, unknown> = {
      eth_chainId: chain,
      eth_blockNumber: '0x' + confirmations.toString(16),
      eth_getTransactionByHash: {
        hash: txHash,
        from: addresses[1],
        to: event.address,
        value: '0x0',
        blockHash,
        blockNumber: '0x1',
      },
      eth_getTransactionReceipt: {
        transactionHash: txHash,
        status: '0x1',
        blockHash,
        logs: [event],
      },
      eth_getBlockByNumber: { hash: blockHash, timestamp: '0x' + now.toString(16) },
    };
    vi.stubGlobal('fetch', async (url: string, options: { body: string }) => {
      expect(url).toBe('https://' + rpc + '-rpc.publicnode.com');
      return Response.json({
        result: data[(JSON.parse(options.body) as { method: string }).method],
      });
    });
    const row: Deposit = {
      ...d,
      asset: 'USDT',
      network,
      address,
      amount_atomic: amount.toString(),
    };
    expect(await confirmed(row, hash)).toBe(true);
    expect(await confirmed({ ...row, token_master: contract }, hash)).toBe(true);
    event.topics[1] = event.topics[2]!;
    expect(await confirmed(row, hash)).toBe(false);
    event.topics[1] = '0x' + '22'.repeat(20).padStart(64, '0');
    const receipt = data.eth_getTransactionReceipt as { logs: (typeof event)[]; status: string };
    receipt.status = '0x0';
    expect(await confirmed(row, hash)).toBe(false);
    receipt.status = '0x1';
    receipt.logs.push({ ...event, topics: [event.topics[0]!, event.topics[2]!, event.topics[1]] });
    expect(await confirmed(row, hash)).toBe(false);
    receipt.logs.pop();
    expect(await confirmed({ ...row, token_master: '0x00' }, hash)).toBe(false);
    expect(await confirmed({ ...row, amount_atomic: '12001' }, hash)).toBe(false);
    expect(await confirmed({ ...row, address: '0x' + '22'.repeat(20) }, hash)).toBe(false);
    data.eth_blockNumber = '0x' + (confirmations - 1).toString(16);
    expect(await confirmed(row, hash)).toBe(false);
    data.eth_blockNumber = '0x' + confirmations.toString(16);
    data.eth_chainId = chain === '0x1' ? '0x38' : '0x1';
    expect(await confirmed(row, hash)).toBe(false);
    data.eth_chainId = chain;
    event.address =
      network === 'BEP20'
        ? '0xdac17f958d2ee523a2206206994597c13d831ec7'
        : '0x55d398326f99059ff775485246999027b3197955';
    expect(await confirmed(row, hash)).toBe(false);
  },
);
