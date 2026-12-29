import { z } from 'zod';
import bs58check from 'bs58check';
import { type Asset, assets, evmUsdt, isEvmToken, normalize } from './crypto-policy';

const hex = z.string().regex(/^0x[0-9a-f]+$/i);
const uint = z.number().int().nonnegative();
const transfer = 'ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const usdt = 'a614f803b6fd780986a42c78ec9c7f77e6ded13c';
export interface Deposit {
  asset: Asset;
  network?: string;
  token_master?: string | null;
  address: string;
  amount_atomic: string;
  created_at: Date;
  expires_at: Date;
}
async function request(url: string, body?: object): Promise<unknown> {
  const res = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(7000),
    ...(body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (!res.ok) throw new Error('Chain service unavailable');
  return res.json();
}
export async function confirmed(d: Deposit, hash: string) {
  const fits = (amount: bigint, ms: number) =>
    amount === BigInt(d.amount_atomic) &&
    ms >= d.created_at.getTime() &&
    ms <= d.expires_at.getTime();
  if (!/^[a-f0-9]{64}$/.test(hash)) return false;
  if (d.asset === 'USDT' && isEvmToken(d.network)) {
    const token = evmUsdt[d.network];
    if (d.token_master && d.token_master !== token.contract) return false;
    return evm(d, hash, fits, token.contract);
  }
  if (d.network !== undefined && d.network !== assets[d.asset].network) return false;
  const verify = {
    BTC: utxo,
    DOGE: utxo,
    ETH: evm,
    BNB: evm,
    TRX: tronTx,
    USDT: tronTx,
    GRAM: jetton,
    TON: tonTx,
  }[d.asset];
  return verify(d, hash, fits);
}
async function utxo(d: Deposit, hash: string, fits: (amount: bigint, ms: number) => boolean) {
  const chain = d.asset.toLowerCase();
  const tx = z
    .object({
      hash: z.string(),
      confirmations: uint,
      confirmed: z.string(),
      double_spend: z.boolean(),
      inputs: z.array(z.object({ addresses: z.array(z.string().min(1)).min(1) })).min(1),
      vin_sz: uint.optional(),
      vout_sz: uint.optional(),
      next_inputs: z.string().optional(),
      next_outputs: z.string().optional(),
      outputs: z.array(z.object({ addresses: z.array(z.string()).optional(), value: uint })),
    })
    .parse(
      await request('https://api.blockcypher.com/v1/' + chain + '/main/txs/' + hash + '?limit=500'),
    );
  return (
    tx.hash === hash &&
    !tx.double_spend &&
    tx.confirmations >= (chain === 'btc' ? 3 : 12) &&
    !tx.next_inputs &&
    !tx.next_outputs &&
    (tx.vin_sz === undefined || tx.vin_sz === tx.inputs.length) &&
    (tx.vout_sz === undefined || tx.vout_sz === tx.outputs.length) &&
    !tx.inputs.some((input) => input.addresses.includes(d.address)) &&
    fits(
      tx.outputs.reduce(
        (sum, o) =>
          o.addresses?.length === 1 && o.addresses[0] === d.address ? sum + BigInt(o.value) : sum,
        0n,
      ),
      Date.parse(tx.confirmed),
    )
  );
}

const tokenLog = z.object({
  address: z.string(),
  topics: z.array(z.string()),
  data: z.string(),
  removed: z.boolean().optional(),
});

function readTransfer(log: z.infer<typeof tokenLog>, prefix: '0x' | '') {
  const [, from, to] = log.topics;
  if (
    !from ||
    !to ||
    log.topics.length !== 3 ||
    !log.topics
      .slice(1)
      .every((t) => t.startsWith(prefix) && /^0{24}[a-f0-9]{40}$/i.test(t.slice(prefix.length))) ||
    !log.data.startsWith(prefix) ||
    !/^[a-f0-9]{64}$/i.test(log.data.slice(prefix.length))
  )
    return null;
  return {
    from: from.toLowerCase(),
    to: to.toLowerCase(),
    value: BigInt('0x' + log.data.slice(prefix.length)),
  };
}

// Both EVM and TRON encode Transfer(address,address,uint256) in 32-byte words.
// A payment must be inbound only. Never count a wallet's own spend as a deposit.
function tokenAmount(
  logs: z.infer<typeof tokenLog>[],
  destination: string,
  contract: string,
  prefix: '0x' | '',
): bigint {
  const recipient = prefix + destination.toLowerCase().padStart(64, '0');
  let received = 0n;
  for (const log of logs) {
    if (
      log.removed ||
      log.address.toLowerCase() !== contract ||
      log.topics[0]?.toLowerCase() !== prefix + transfer
    )
      continue;
    const event = readTransfer(log, prefix);
    if (!event || (event.from === recipient && event.value > 0n)) return 0n;
    if (event.to === recipient) received += event.value;
  }
  return received;
}
function evmChain(d: Deposit) {
  return d.asset === 'BNB' || d.network === 'BEP20'
    ? { endpoint: 'https://bsc-rpc.publicnode.com', chainId: '0x38', confirmations: 20n }
    : { endpoint: 'https://ethereum-rpc.publicnode.com', chainId: '0x1', confirmations: 64n };
}
async function evm(
  d: Deposit,
  hash: string,
  fits: (amount: bigint, ms: number) => boolean,
  contract?: string,
) {
  const { endpoint, chainId, confirmations } = evmChain(d);
  async function rpc(method: string, params: unknown[]) {
    const response = z
      .object({ result: z.unknown().optional(), error: z.unknown().optional() })
      .parse(await request(endpoint, { jsonrpc: '2.0', id: 1, method, params }));
    if (response.error || response.result === undefined) throw new Error('RPC unavailable');
    return response.result;
  }
  const [chain, raw, receipt, tip] = await Promise.all([
    rpc('eth_chainId', []),
    rpc('eth_getTransactionByHash', ['0x' + hash]),
    rpc('eth_getTransactionReceipt', ['0x' + hash]),
    rpc('eth_blockNumber', []),
  ]);
  const tx = z
    .object({
      hash: hex,
      from: z.string().regex(/^0x[a-f0-9]{40}$/i),
      to: hex,
      value: hex,
      blockHash: hex,
      blockNumber: hex,
    })
    .parse(raw);
  const r = z.object({ status: hex, transactionHash: hex, blockHash: hex }).parse(receipt);
  if (
    chain !== chainId ||
    r.status !== '0x1' ||
    tx.hash !== '0x' + hash ||
    tx.hash !== r.transactionHash ||
    tx.blockHash !== r.blockHash ||
    (!contract &&
      (normalize(d.asset, tx.from) === normalize(d.asset, d.address) ||
        normalize(d.asset, tx.to) !== normalize(d.asset, d.address))) ||
    BigInt(hex.parse(tip)) - BigInt(tx.blockNumber) + 1n < confirmations
  )
    return false;
  const block = z
    .object({ timestamp: hex, hash: hex })
    .parse(await rpc('eth_getBlockByNumber', [tx.blockNumber, false]));
  const received = contract
    ? tokenAmount(
        z.object({ logs: z.array(tokenLog) }).parse(receipt).logs,
        d.address.slice(2),
        contract,
        '0x',
      )
    : BigInt(tx.value);
  return block.hash === tx.blockHash && fits(received, Number(BigInt(block.timestamp)) * 1000);
}
async function jetton(d: Deposit, hash: string, fits: (amount: bigint, ms: number) => boolean) {
  if (!d.token_master) return false;
  const params = new URLSearchParams({
    owner_address: d.address,
    jetton_master: d.token_master,
    direction: 'in',
    start_utime: String(Math.floor(d.created_at.getTime() / 1000)),
    end_utime: String(Math.floor(d.expires_at.getTime() / 1000)),
    limit: '1000',
  });
  const raw = await request('https://toncenter.com/api/v3/jetton/transfers?' + params.toString());
  const { jetton_transfers } = z
    .object({
      jetton_transfers: z.array(
        z.object({
          transaction_hash: z.string(),
          transaction_now: uint,
          transaction_aborted: z.boolean(),
          source: z.string().min(1),
          destination: z.string(),
          jetton_master: z.string(),
          amount: z.string(),
        }),
      ),
    })
    .parse(raw);
  return jetton_transfers.some(
    (t) =>
      !t.transaction_aborted &&
      Buffer.from(t.transaction_hash, 'base64').toString('hex') === hash &&
      t.source.toLowerCase() !== d.address &&
      t.destination.toLowerCase() === d.address &&
      t.jetton_master.toLowerCase() === d.token_master &&
      fits(BigInt(t.amount), t.transaction_now * 1000),
  );
}
async function tonTx(d: Deposit, hash: string, fits: (amount: bigint, ms: number) => boolean) {
  const raw = await request(
    'https://toncenter.com/api/v3/transactions?hash=' +
      hash +
      '&account=' +
      encodeURIComponent(d.address) +
      '&limit=1',
  );
  const [tx] = z
    .object({
      transactions: z.array(
        z.object({
          account: z.string(),
          hash: z.string(),
          now: uint,
          mc_block_seqno: uint,
          description: z.object({ aborted: z.literal(false) }),
          in_msg: z.object({
            source: z.string().min(1),
            destination: z.string(),
            value: z.string(),
            bounced: z.literal(false),
          }),
        }),
      ),
    })
    .parse(raw).transactions;
  return (
    !!tx &&
    tx.mc_block_seqno > 0 &&
    Buffer.from(tx.hash, 'base64').toString('hex') === hash &&
    tx.account.toLowerCase() === d.address &&
    tx.in_msg.source.toLowerCase() !== d.address &&
    tx.in_msg.destination.toLowerCase() === d.address &&
    fits(BigInt(tx.in_msg.value), tx.now * 1000)
  );
}
async function tronTx(d: Deposit, hash: string, fits: (amount: bigint, ms: number) => boolean) {
  const tron = 'https://api.trongrid.io/walletsolidity/';
  const info = z
    .object({
      id: z.string(),
      blockTimeStamp: uint,
      result: z.string().optional(),
      receipt: z.object({ result: z.literal('SUCCESS').optional() }),
      log: z.array(tokenLog).optional(),
    })
    .parse(await request(tron + 'gettransactioninfobyid', { value: hash }));
  if (info.id !== hash || info.result === 'FAILED') return false;
  const dest = Buffer.from(bs58check.decode(d.address)).toString('hex');
  if (d.asset === 'USDT') {
    return (
      info.receipt.result === 'SUCCESS' &&
      fits(tokenAmount(info.log ?? [], dest.slice(2), usdt, ''), info.blockTimeStamp)
    );
  }
  const tx = z
    .object({
      txID: z.string(),
      ret: z.array(z.object({ contractRet: z.literal('SUCCESS') })).length(1),
      raw_data: z.object({
        contract: z
          .array(
            z.object({
              type: z.literal('TransferContract'),
              parameter: z.object({
                value: z.object({
                  owner_address: z.string().regex(/^41[a-f0-9]{40}$/i),
                  to_address: z.string(),
                  amount: uint,
                }),
              }),
            }),
          )
          .length(1),
      }),
    })
    .parse(await request(tron + 'gettransactionbyid', { value: hash }));
  const value = tx.raw_data.contract[0]?.parameter.value;
  if (!value) return false;
  return (
    tx.txID === hash &&
    value.owner_address.toLowerCase() !== dest &&
    value.to_address === dest &&
    fits(BigInt(value.amount), info.blockTimeStamp)
  );
}
