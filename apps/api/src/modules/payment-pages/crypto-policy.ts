import { getAddress } from '@ethersproject/address';
import { bech32, bech32m } from 'bech32';
import bs58check from 'bs58check';
import { z } from 'zod';
import { randomInt } from 'node:crypto';

const tron = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;
const evm = /^0x[a-fA-F0-9]{40}$/;
export const assets = {
  USDT: { network: 'TRC20', decimals: 6, address: tron },
  TRX: { network: 'TRON', decimals: 6, address: tron },
  BNB: { network: 'BSC', decimals: 18, address: evm },
  ETH: { network: 'Ethereum', decimals: 18, address: evm },
  BTC: {
    network: 'Bitcoin',
    decimals: 8,
    address: /^(?:[13][1-9A-HJ-NP-Za-km-z]{25,34}|bc1[a-z0-9]{25,87})$/,
  },
  DOGE: { network: 'Dogecoin', decimals: 8, address: /^[DA9][1-9A-HJ-NP-Za-km-z]{33}$/ },
  GRAM: { network: 'TON Jetton', decimals: 9, address: /^0:[0-9a-f]{64}$/ },
  TON: { network: 'TON', decimals: 9, address: /^0:[0-9a-f]{64}$/ },
} as const;
export type Asset = keyof typeof assets;
export const symbolSchema = z.enum(['USDT', 'TRX', 'BNB', 'ETH', 'BTC', 'DOGE', 'TON', 'GRAM']);
export const sourceSchema = z.enum(['iran', 'international']);
export const evmUsdt = {
  ERC20: { decimals: 6, contract: '0xdac17f958d2ee523a2206206994597c13d831ec7' },
  BEP20: { decimals: 18, contract: '0x55d398326f99059ff775485246999027b3197955' },
} as const;
export function isEvmToken(network?: string): network is keyof typeof evmUsdt {
  return network === 'ERC20' || network === 'BEP20';
}
export function normalize(asset: Asset, address: string, network?: string) {
  return asset === 'ETH' || asset === 'BNB' || isEvmToken(network)
    ? address.toLowerCase()
    : address;
}
// Existing settings use bare symbols for their original networks (USDT = TRC20).
export const routeSchema = z.enum([...symbolSchema.options, 'USDT:ERC20', 'USDT:BEP20']);
export function routeKey(wallet: {
  asset: Asset;
  network?: string | undefined;
}): z.infer<typeof routeSchema> {
  return wallet.asset === 'USDT' && isEvmToken(wallet.network)
    ? `USDT:${wallet.network}`
    : wallet.asset;
}
export function routeInfo(key: z.infer<typeof routeSchema>) {
  if (key === 'USDT:ERC20' || key === 'USDT:BEP20') {
    return { key, asset: 'USDT' as const, network: key === 'USDT:BEP20' ? 'BEP20' : 'ERC20' };
  }
  return { key, asset: key, network: assets[key].network };
}
export function depositTerms(wallet: z.infer<typeof walletSchema>) {
  const { network, key } = routeInfo(routeKey(wallet));
  const token = isEvmToken(network) ? evmUsdt[network] : undefined;
  return {
    network,
    key,
    decimals: token?.decimals ?? wallet.decimals ?? assets[wallet.asset].decimals,
    master: token?.contract ?? wallet.master,
  };
}
function validSegwit(address: string) {
  const decoded = bech32.decodeUnsafe(address) ?? bech32m.decodeUnsafe(address);
  if (!decoded || decoded.prefix !== 'bc') return false;
  const [version, ...words] = decoded.words;
  const bytes = bech32.fromWordsUnsafe(words);
  if (!bytes) return false;
  if (version === 0) return !!bech32.decodeUnsafe(address) && [20, 32].includes(bytes.length);
  return version === 1 && !!bech32m.decodeUnsafe(address) && bytes.length === 32;
}

function validEvm(address: string) {
  if (!evm.test(address) || /^0x0+$/.test(address)) return false;
  try {
    const canonical = getAddress(address).toLowerCase();
    return !Object.values(evmUsdt).some((t) => t.contract === canonical);
  } catch {
    return false;
  }
}
function validDestination(asset: Asset, address: string, network?: string) {
  if (asset === 'ETH' || asset === 'BNB' || isEvmToken(network)) {
    return validEvm(address);
  }
  if (!assets[asset].address.test(address) || /^0:0+$/.test(address)) return false;
  if (asset === 'BTC' && address.startsWith('bc1')) return validSegwit(address);
  if (asset === 'TON' || asset === 'GRAM') return true;
  return validBase58(asset, address);
}

function validBase58(asset: Asset, address: string) {
  const bytes = bs58check.decodeUnsafe(address);
  if (bytes?.length !== 21) return false;
  if (asset === 'DOGE') return bytes[0] === 30 || bytes[0] === 22;
  if (asset === 'BTC') return bytes[0] === 0 || bytes[0] === 5;
  return (
    bytes[0] === 65 &&
    bytes.slice(1).some((b) => b !== 0) &&
    Buffer.from(bytes.slice(1)).toString('hex') !== 'a614f803b6fd780986a42c78ec9c7f77e6ded13c'
  );
}
const addressList = z.array(z.string().trim().min(1).max(100)).max(32767);
export const addressPools = z.union([
  z.object({ iran: addressList, international: addressList }).strict(),
  // Older database rows, server configuration and clients use two addresses per source.
  addressList
    .length(4)
    .transform((list) => ({ iran: list.slice(0, 2), international: list.slice(2) })),
]);
export const walletSchema = z
  .object({
    master: z
      .string()
      .regex(/^0:[0-9a-f]{64}$/)
      .optional(),
    decimals: z.number().int().min(1).max(18).optional(),
    merchant: z.uuid(),
    asset: symbolSchema,
    network: z.string().optional(),
    addresses: addressPools,
  })
  .strict()
  .refine((w) => w.network === undefined || routeInfo(routeKey(w)).network === w.network)
  .refine(
    ({ addresses, asset, master, decimals, network }) =>
      (asset === 'GRAM'
        ? !!master && !!decimals
        : master === undefined && decimals === undefined) &&
      [...addresses.iran, ...addresses.international].every(
        (a) => a !== master && validDestination(asset, a, network),
      ) &&
      addresses.iran.length + addresses.international.length > 0,
  );
export function readWallets(raw: string) {
  const rows = z
    .array(walletSchema)
    .parse(JSON.parse(raw || '[]'))
    .map((w) => ({
      ...w,
      addresses: {
        iran: w.addresses.iran.map((a) => normalize(w.asset, a, w.network)),
        international: w.addresses.international.map((a) => normalize(w.asset, a, w.network)),
      },
    }));
  const owners = new Map<string, string>();
  const configured = new Set<string>();
  for (const row of rows) {
    const { merchant, addresses } = row;
    const key = merchant + ':' + routeKey(row);
    if (configured.has(key)) throw new Error('Duplicate asset and network for merchant');
    configured.add(key);
    const seen = new Set<string>();
    for (const source of sourceSchema.options) {
      const owner = merchant + ':' + source;
      for (const id of addresses[source]) {
        if (seen.has(id) || (owners.has(id) && owners.get(id) !== owner))
          throw new Error('Duplicate wallet or wallet shared across sources or merchants');
        seen.add(id);
        owners.set(id, owner);
      }
    }
  }
  return rows;
}
export function chooseSlot(pool: readonly string[]) {
  return randomInt(pool.length);
}
export function atomicQuote(
  rial: bigint,
  rate: bigint,
  asset: Asset,
  offset: number,
  decimals: number = assets[asset].decimals,
) {
  // Exchanges generally withdraw at most eight decimal places.
  const step = 10n ** BigInt(Math.max(0, decimals - 8));
  const scale = 10n ** BigInt(decimals);
  const base = (rial * scale + rate * step - 1n) / (rate * step);
  const amount = (base + BigInt(offset)) * step;
  // Never charge over 0.5% for withdrawal precision and uniqueness.
  if (amount * rate * 1000n > rial * scale * 1005n) return null;
  return amount;
}
export function displayAmount(units: string, decimals: number) {
  const s = units.padStart(decimals + 1, '0');
  return (s.slice(0, -decimals) + '.' + s.slice(-decimals)).replace(/0+$/, '').replace(/\.$/, '');
}
