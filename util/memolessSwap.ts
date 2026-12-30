import { THORChain } from '@xchainjs/xchain-thorchain';
import { type AnyAsset, assetFromStringEx, assetToString, baseAmount } from '@xchainjs/xchain-util';
import type { Wallet } from '@xchainjs/xchain-wallet';
import { THORNODE_URL } from '~/api/thorchainEndpoints';
import type { MemolessSwap } from '~/types';
import { getDepositMarginSeconds, getReferenceDecimals } from '~/util/memolessAssets';
import { readPriceLimit } from '~/util/priceLimit';
import { AssetRuneNative } from '~/util/thorClient';
import { getThorchainStatus, type InboundAddress, isActionPaused } from '~/util/thorchainStatus';

/**
 * Swap of coins kept in any other wallet. The memo of the swap is registered on THORChain, which returns a 5-digit
 * reference. The user sends a plain transfer with the reference placed in the last digits of the amount.
 * https://dev.thorchain.org/swap-guide/memoless-swaps.html
 *
 * All amounts are integers with 8 decimals (as THORChain keeps them), because every digit matters here.
 */
const THORCHAIN_DECIMALS = 8;
const ONE_COIN = 10n ** BigInt(THORCHAIN_DECIMALS);
const REFERENCE_DIGITS = 5;
const MAX_MEMO_LENGTH = 250;
// blocks take a bit more than 6 seconds, so the calculated deadline is never too late
const SECONDS_PER_BLOCK = 6;
// default MemolessTxnTTL, used until THORChain returns the exact expiration height
const REFERENCE_TTL_BLOCKS = 3600;
const REGISTRATION_TIMEOUT_MS = 10 * 60 * 1000;

export type MemolessErrorCode
  = 'halted' | 'chainHalted' | 'payoutsPaused' | 'invalidDestination' | 'invalidRefund' | 'amountTooLow' | 'addressTooLong' | 'unexpectedMemo'
    | 'quoteExpired' | 'notConfirmed' | 'tooLate' | 'thornode';

/** The code is a key of the translated message, details are its parameter. */
export class MemolessError extends Error {
  constructor(readonly code: MemolessErrorCode, readonly details = '') {
    super(details ? `${code}: ${details}` : code);
  }
}

export interface MemolessQuote {
  fromAsset: AnyAsset;
  toAsset: AnyAsset;
  destinationAddress: string;
  refundAddress: string;
  /** The lowest amount of the deposit, the reference is added to it */
  amount: bigint;
  /** The deposit is lower than this */
  maxAmount: bigint;
  expectedOutput: bigint;
  /** The swap is refunded when the output would be lower */
  minOutput: bigint;
  /** Only parts of the swap can be refunded */
  isInParts: boolean;
  /** Approximate, the price grows with the number of references in use */
  registrationCost: bigint;
  memo: string;
  durationSeconds: number;
  expiresAt: number;
}
export interface MemolessDeposit {
  address: string;
  amount: bigint;
  /** Time (ms) after which the deposit should not be sent */
  deadline: number;
  expiresAtHeight: number;
}

interface InboundVault extends InboundAddress {
  address: string;
}
interface QuoteResponse {
  memo: string;
  expected_amount_out: string;
  recommended_min_amount_in?: string;
  dust_threshold?: string;
  total_swap_seconds?: number;
  expiry: number;
}
interface RegistrationResponse {
  memo: string;
  reference: string;
  height: string;
  registration_hash: string;
  used_by_txs?: string[];
}
interface ReferenceCheckResponse {
  reference: string;
  /** true means that nobody uses the reference, so a deposit with it would NOT be swapped */
  available: boolean;
  expires_at: string;
  usage_count: string;
  memo: string;
}
interface TxStatusResponse {
  tx?: { coins?: { amount: string }[] };
  planned_out_txs?: { refund: boolean, coin: { asset: string, amount: string } }[];
  out_txs?: { id: string, memo?: string }[];
  stages: Partial<Record<'inbound_finalised' | 'outbound_signed', { completed: boolean }>> & { swap_status?: { pending: boolean } };
}

// *** AMOUNTS ***

/** Returns null when the text is not a number. Digits after the 8th decimal place are cut. */
export function parseAmount(text: string): bigint | null {
  const match = text.trim().replace(',', '.').match(/^(\d*)\.?(\d*)$/);
  if (!match || !(match[1] || match[2])) {
    return null;
  }
  return BigInt(match[1] || 0) * ONE_COIN + BigInt(match[2].slice(0, THORCHAIN_DECIMALS).padEnd(THORCHAIN_DECIMALS, '0'));
}

export function formatAmount(amount: bigint | string, minDecimals = 0) {
  const digits = BigInt(amount).toString().padStart(THORCHAIN_DECIMALS + 1, '0');
  const decimals = digits.slice(-THORCHAIN_DECIMALS).replace(/0+$/, '').padEnd(minDecimals, '0');
  return `${digits.slice(0, -THORCHAIN_DECIMALS)}${decimals ? `.${decimals}` : ''}`;
}

// value of 1 in the last decimal place which the reference is read from
function getReferenceUnit(asset: AnyAsset) {
  return 10n ** BigInt(THORCHAIN_DECIMALS - getReferenceDecimals(asset));
}

/** Digits below the step are taken by the reference. */
export function getAmountStep(asset: AnyAsset) {
  return getReferenceUnit(asset) * 10n ** BigInt(REFERENCE_DIGITS);
}

export function roundDownToStep(asset: AnyAsset, amount: bigint) {
  return amount - amount % getAmountStep(asset);
}

export function encodeReference(asset: AnyAsset, amount: bigint, reference: string) {
  // zero can not be used as a reference, because it can not be distinguished from a round amount
  if (!new RegExp(`^\\d{${REFERENCE_DIGITS}}$`).test(reference) || Number(reference) === 0) {
    throw new MemolessError('notConfirmed', reference);
  }
  return roundDownToStep(asset, amount) + BigInt(reference) * getReferenceUnit(asset);
}

/** The amount with all digits of the reference, split to make them visible. */
export function formatDepositAmount(asset: AnyAsset, amount: bigint) {
  const text = formatAmount(amount, getReferenceDecimals(asset));
  return { text, start: text.slice(0, -REFERENCE_DIGITS), reference: text.slice(-REFERENCE_DIGITS) };
}

// *** THORNODE ***

async function fetchThornode<T>(path: string, query?: Record<string, string | number>): Promise<T> {
  try {
    // an old response could contain a retired vault or somebody else's reference
    return await $fetch(`${THORNODE_URL}/thorchain${path}`, { query, cache: 'no-store' }) as T;
  } catch (error: any) {
    throw new MemolessError('thornode', error.data?.message ?? error.message);
  }
}

function isThornodeError(error: unknown, text: string) {
  return error instanceof MemolessError && error.code === 'thornode' && error.details.includes(text);
}

/** Vault of the source chain, but only when THORChain can swap between these chains now. */
async function getActiveInbound(fromAsset: AnyAsset, toAsset: AnyAsset) {
  const [mimir, inbounds] = await Promise.all([
    fetchThornode<Record<string, number>>('/mimir'),
    fetchThornode<InboundVault[]>('/inbound_addresses')
  ]);
  // The values are block heights. A pause planned for later also counts, because it could start before the coins arrive
  const status = getThorchainStatus(mimir, inbounds, Infinity);
  if (isActionPaused(status, 'memoless')) {
    throw new MemolessError('halted');
  }
  const assets = [fromAsset, toAsset];
  const pausedAsset = assets.find(asset => isActionPaused(status, 'swap', asset));
  const inbound = inbounds.find(({ chain }) => chain === fromAsset.chain);
  if (pausedAsset || !inbound?.address) {
    throw new MemolessError('chainHalted', (pausedAsset ?? fromAsset).chain);
  }
  // Trading can work while THORChain does not send coins out. The payout, or the refund on the source chain, would then wait
  const waitingAsset = assets.find(asset => isActionPaused(status, 'payout', asset));
  if (waitingAsset) {
    throw new MemolessError('payoutsPaused', waitingAsset.chain);
  }
  return { inbound, mimir };
}

// *** QUOTE ***

interface QuoteParams {
  fromAsset: AnyAsset;
  toAsset: AnyAsset;
  amount: bigint;
  destinationAddress: string;
  refundAddress: string;
  toleranceBps: number;
}

export function normalizeAddress(address: string) {
  return address.trim().replace(/^bitcoincash:/i, ''); // colon separates parts of the memo
}

function getMinAmount(asset: AnyAsset, recommended: string | number = 0, dustThreshold: string | number = 0) {
  const step = getAmountStep(asset);
  // vaults ignore transactions which do not exceed the dust threshold
  const [min] = [BigInt(recommended), BigInt(dustThreshold) + 1n, step].sort((a, b) => a > b ? -1 : 1);
  return (min + step - 1n) / step * step;
}

function toQuoteError(error: unknown, { fromAsset, toAsset }: QuoteParams) {
  const details = (error as MemolessError).details ?? '';
  const minAmount = details.match(/recommended_min_amount_in: (\d+)/)?.[1];
  if (minAmount) {
    return new MemolessError('amountTooLow', `${formatAmount(getMinAmount(fromAsset, minAmount))} ${fromAsset.ticker}`);
  }
  if (details.includes('bad refund address')) {
    return new MemolessError('invalidRefund', fromAsset.chain);
  }
  if (details.includes('destination address')) {
    return new MemolessError('invalidDestination', toAsset.chain);
  }
  if (details.includes('memo too long')) {
    return new MemolessError('addressTooLong');
  }
  return error;
}

async function fetchQuote({ fromAsset, toAsset, amount, destinationAddress, refundAddress, toleranceBps }: QuoteParams) {
  const query = {
    from_asset: assetToString(fromAsset),
    to_asset: assetToString(toAsset),
    amount: amount.toString(),
    destination: destinationAddress,
    liquidity_tolerance_bps: toleranceBps
  };
  try {
    return await fetchThornode<QuoteResponse>('/quote/swap', { ...query, refund_address: refundAddress });
  } catch (error) {
    if (!isThornodeError(error, 'memo too long for source chain')) {
      throw error;
    }
    // The limit of 80 bytes on UTXO chains does not matter here, because the memo is kept on THORChain.
    // Addresses are validated before the length of the memo, so at this point the refund address is known to be correct
    const quote = await fetchThornode<QuoteResponse>('/quote/swap', query);
    const parts = quote.memo.split(':');
    parts[2] = `${parts[2]}/${refundAddress}`;
    return { ...quote, memo: parts.join(':') };
  }
}

/** The memo decides where the money goes, so it is compared with what the user has entered. */
function getCheckedPriceLimit(memo: string, { destinationAddress, refundAddress }: QuoteParams) {
  const [action, , addresses] = memo.split(':');
  const priceLimit = readPriceLimit(memo);
  if (action !== '=' || addresses !== `${destinationAddress}/${refundAddress}` || !priceLimit.minOutput) {
    throw new MemolessError('unexpectedMemo');
  }
  return priceLimit;
}

function getRegistrationMemo(fromAsset: AnyAsset, memo: string) {
  return `REFERENCE:${assetToString(fromAsset)}:${memo}`;
}

/**
 * The quote is made for the amount rounded down to the place taken by the reference.
 * The deposit is never lower, so rounding can not break the price limit.
 */
export async function quoteMemolessSwap(input: QuoteParams): Promise<MemolessQuote> {
  const { fromAsset, toAsset } = input;
  const params = {
    ...input,
    amount: roundDownToStep(fromAsset, input.amount),
    destinationAddress: normalizeAddress(input.destinationAddress),
    refundAddress: normalizeAddress(input.refundAddress)
  };
  if (!params.destinationAddress) {
    throw new MemolessError('invalidDestination', toAsset.chain);
  }
  if (!params.refundAddress) {
    throw new MemolessError('invalidRefund', fromAsset.chain);
  }
  if (params.amount === 0n) {
    throw new MemolessError('amountTooLow', `${formatAmount(getAmountStep(fromAsset))} ${fromAsset.ticker}`);
  }

  const [{ mimir }, network] = await Promise.all([
    getActiveInbound(fromAsset, toAsset),
    fetchThornode<{ native_tx_fee_rune: string }>('/network')
  ]);
  const quote = await fetchQuote(params).catch((error) => {
    throw toQuoteError(error, params);
  });
  const minAmount = getMinAmount(fromAsset, quote.recommended_min_amount_in, quote.dust_threshold);
  if (params.amount < minAmount) {
    throw new MemolessError('amountTooLow', `${formatAmount(minAmount)} ${fromAsset.ticker}`);
  }
  const { minOutput, isInParts } = getCheckedPriceLimit(quote.memo, params);
  if (getRegistrationMemo(fromAsset, quote.memo).length > MAX_MEMO_LENGTH) {
    throw new MemolessError('addressTooLong');
  }

  return {
    fromAsset,
    toAsset,
    destinationAddress: params.destinationAddress,
    refundAddress: params.refundAddress,
    amount: params.amount,
    maxAmount: params.amount + getAmountStep(fromAsset),
    expectedOutput: BigInt(quote.expected_amount_out),
    minOutput,
    isInParts,
    registrationCost: BigInt(mimir.MEMOLESSTXNCOST ?? 0) + BigInt(network.native_tx_fee_rune ?? 0),
    memo: quote.memo,
    durationSeconds: quote.total_swap_seconds ?? 0,
    expiresAt: quote.expiry * 1000
  };
}

// *** REGISTRATION AND DEPOSIT ***

/** Registers the memo on THORChain, paid in RUNE. Returns hash of the transaction, which the reference is found by. */
export async function registerMemolessSwap(wallet: Wallet, { fromAsset, toAsset, memo, expiresAt }: MemolessQuote): Promise<string> {
  if (Date.now() >= expiresAt) {
    throw new MemolessError('quoteExpired');
  }
  await getActiveInbound(fromAsset, toAsset);
  return wallet.deposit({
    chain: THORChain,
    asset: AssetRuneNative,
    amount: baseAmount(0, THORCHAIN_DECIMALS), // only the fee is paid
    memo: getRegistrationMemo(fromAsset, memo)
  });
}

/**
 * The only place which tells the user where and how much to send.
 * It throws unless THORChain confirms that a deposit of exactly this amount makes exactly this swap.
 */
export async function getMemolessDeposit(swap: MemolessSwap): Promise<MemolessDeposit> {
  const fromAsset = assetFromStringEx(swap.fromAsset);
  const amount = encodeReference(fromAsset, BigInt(swap.amount), swap.reference ?? '');
  const [{ inbound }, check, lastBlocks] = await Promise.all([
    getActiveInbound(fromAsset, assetFromStringEx(swap.toAsset)),
    fetchThornode<ReferenceCheckResponse>(`/memo/check/${swap.fromAsset}/${amount}`),
    fetchThornode<{ thorchain: number }[]>('/lastblock')
  ]);
  const isConfirmed = check.available === false
    && check.reference === swap.reference
    && check.memo === swap.memo
    && Number(check.usage_count) === 0;
  if (!isConfirmed) {
    throw new MemolessError('notConfirmed', swap.reference);
  }
  const expiresAtHeight = Number(check.expires_at);
  const secondsLeft = (expiresAtHeight - lastBlocks[0].thorchain) * SECONDS_PER_BLOCK - getDepositMarginSeconds(fromAsset);
  if (!(secondsLeft > 0)) {
    throw new MemolessError('tooLate');
  }
  return { address: inbound.address, amount, deadline: Date.now() + secondsLeft * 1000, expiresAtHeight };
}

// *** STATUS ***

async function getRegistration({ registrationHash, memo }: MemolessSwap) {
  try {
    const registration = await fetchThornode<RegistrationResponse>(`/memo/${registrationHash}`);
    // references are recycled after they expire, so it could already belong to somebody else
    return registration.registration_hash.toUpperCase() === registrationHash.toUpperCase() && registration.memo === memo ? registration : null;
  } catch (error) {
    if (isThornodeError(error, 'not found')) {
      return null;
    }
    throw error;
  }
}

async function getDepositStatus(depositTxId: string): Promise<Partial<MemolessSwap>> {
  let response: TxStatusResponse;
  try {
    response = await fetchThornode<TxStatusResponse>(`/tx/status/${depositTxId}`);
  } catch {
    // The reference is already used, so the deposit details must not be shown again whatever happens here.
    // THORNode also can not find older Solana transactions, because it kept their case-sensitive ids in upper case
    return { depositTxId, status: 'swapping' };
  }
  const { tx, stages, planned_out_txs, out_txs } = response;
  const depositAmount = tx?.coins?.[0]?.amount;
  const planned = planned_out_txs ?? [];
  const sent = out_txs ?? [];
  const isSent = planned.length > 0 && (sent.length >= planned.length || stages.outbound_signed?.completed);
  if (!stages.inbound_finalised?.completed || stages.swap_status?.pending || !isSent) {
    return { depositTxId, depositAmount, status: 'swapping' };
  }
  const payout = planned.find(({ refund }) => !refund);
  return {
    depositTxId,
    depositAmount,
    status: payout ? 'done' : 'refunded',
    output: payout?.coin.amount,
    // a part of the deposit is refunded when the price limit is reached in the middle of the swap
    isPartlyRefunded: !!payout && planned.some(({ refund }) => refund)
  };
}

/** A stranger can use the reference first (dust is sent to vaults all the time), then it is not the deposit of the user. */
export function isDifferentDeposit({ fromAsset, amount, reference, depositAmount }: MemolessSwap) {
  return !!depositAmount && BigInt(depositAmount) !== encodeReference(assetFromStringEx(fromAsset), BigInt(amount), reference);
}

/** Current state of the swap. THORChain is the source of truth, nothing depends on what the app has seen before. */
export async function getMemolessSwapUpdate(swap: MemolessSwap): Promise<Partial<MemolessSwap>> {
  if (swap.depositTxId) {
    return getDepositStatus(swap.depositTxId);
  }
  const registration = await getRegistration(swap);
  if (!registration) {
    if (swap.reference) {
      return { status: 'expired' };
    }
    return Date.now() - swap.createdAt > REGISTRATION_TIMEOUT_MS ? { status: 'failed' } : {};
  }
  const [depositTxId] = registration.used_by_txs ?? [];
  if (depositTxId) {
    return { reference: registration.reference, ...await getDepositStatus(depositTxId) };
  }
  const [{ thorchain: height }] = await fetchThornode<{ thorchain: number }[]>('/lastblock');
  const expiresAtHeight = swap.expiresAtHeight ?? Number(registration.height) + REFERENCE_TTL_BLOCKS;
  return { reference: registration.reference, status: height > expiresAtHeight ? 'expired' : 'waiting' };
}
