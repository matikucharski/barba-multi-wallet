import { assetFromStringEx } from '@xchainjs/xchain-util';
import { type Capture, type CaptureEntry, findEntry, memolessCapture } from './replayNetwork';
import { THORNODE_URL } from '~/api/thorchainEndpoints';
import type { MemolessSwap } from '~/types';

export { memolessCapture };

// addresses derived from the public BIP39 test vector
export const EVM_ADDRESS = '0x9858EfFD232B4033E47d90003D41EC34EcaEda94';
export const BTC_ADDRESS = 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu';
export const REGISTRATION_HASH = 'A'.repeat(64);
export const DEPOSIT_HASH = 'B'.repeat(64);
export const REFERENCE = '20002';
export const recordedAt = new Date((memolessCapture as any).capturedAt).getTime();
export const height = findEntry('/lastblock', memolessCapture).body[0].thorchain as number;
export const inbounds = findEntry('/inbound_addresses', memolessCapture).body as any[];
export const mimir = findEntry('/mimir', memolessCapture).body as Record<string, number>;
export const vaultOf = (chain: string) => inbounds.find(inbound => inbound.chain === chain).address as string;
export const recordedQuote = findEntry('from_asset=AVAX.AVAX', memolessCapture).body;

export const quoteParams = {
  fromAsset: assetFromStringEx('AVAX.AVAX'),
  toAsset: assetFromStringEx('ETH.ETH'),
  amount: 1_000_000_000n,
  destinationAddress: EVM_ADDRESS,
  refundAddress: EVM_ADDRESS,
  toleranceBps: 300
};

// Shapes of these responses come from real memoless swaps on mainnet
export const registration = {
  asset: 'AVAX.AVAX',
  memo: recordedQuote.memo,
  reference: REFERENCE,
  height: String(height - 10),
  registration_hash: REGISTRATION_HASH,
  registered_by: memolessCapture.address,
  used_by_txs: [] as string[]
};
export const referenceCheck = {
  reference: REFERENCE,
  available: false,
  expires_at: String(height - 10 + 3600),
  usage_count: '0',
  max_use: '1',
  can_register: false,
  memo: recordedQuote.memo
};
export const notFound = { code: 3, message: `reference memo not found for hash: ${REGISTRATION_HASH}: invalid request`, details: [] as any[] };

const payout = { chain: 'ETH', to_address: EVM_ADDRESS, coin: { asset: 'ETH.ETH', amount: '3810000' }, refund: false };
const refund = { chain: 'AVAX', to_address: EVM_ADDRESS, coin: { asset: 'AVAX.AVAX', amount: '995000000' }, refund: true };
export function txStatus({ planned = [], isSent = true, isPending = false, amount = '1000020002' }: { planned?: ('payout' | 'refund')[], isSent?: boolean, isPending?: boolean, amount?: string } = {}) {
  const outs = planned.map(type => type === 'payout' ? payout : refund);
  return {
    tx: { id: DEPOSIT_HASH, chain: 'AVAX', coins: [{ asset: 'AVAX.AVAX', amount }], memo: recordedQuote.memo },
    planned_out_txs: outs.length ? outs : null,
    out_txs: outs.length && isSent ? outs.map(({ refund }) => ({ id: 'C'.repeat(64), memo: `${refund ? 'REFUND' : 'OUT'}:${DEPOSIT_HASH}` })) : null,
    stages: {
      inbound_finalised: { completed: true },
      swap_status: { pending: isPending },
      ...(outs.length && { outbound_signed: { completed: isSent } })
    }
  };
}

function entry(path: string, body: unknown): CaptureEntry {
  return { phase: 'memoless', method: 'GET', url: `${THORNODE_URL}/thorchain/${path}`, status: 200, ttfbMs: 0, durationMs: 0, body };
}

/** Recorded responses together with responses about a registered reference. */
export const registeredCapture: Capture = {
  ...memolessCapture,
  entries: [
    ...memolessCapture.entries,
    entry(`memo/${REGISTRATION_HASH}`, registration),
    entry(`memo/check/AVAX.AVAX/1000020002`, referenceCheck),
    // the same reference in deposits of other coins and amounts
    ...['AVAX.AVAX/100000020002', 'BTC.BTC/100020002', 'ETH.ETH/100020002', 'XRP.XRP/102000200'].map(deposit => entry(`memo/check/${deposit}`, referenceCheck)),
    entry(`tx/status/${DEPOSIT_HASH}`, txStatus({ planned: ['payout'] }))
  ]
};

export function createSwap(values: Partial<MemolessSwap> = {}): MemolessSwap {
  return {
    registrationHash: REGISTRATION_HASH,
    ownerAddress: memolessCapture.address,
    createdAt: recordedAt,
    status: 'waiting',
    fromAsset: 'AVAX.AVAX',
    toAsset: 'ETH.ETH',
    amount: '1000000000',
    expectedOutput: '3810000',
    minOutput: '3699210',
    destinationAddress: EVM_ADDRESS,
    refundAddress: EVM_ADDRESS,
    memo: recordedQuote.memo,
    reference: REFERENCE,
    ...values
  };
}
