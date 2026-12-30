import { type AnyAsset, AssetType } from '@xchainjs/xchain-util';

/** All values are percents of the expected amount */
export const DEFAULT_PRICE_LIMIT = 3;
export const PRICE_LIMIT_PRESETS = [1, 3, 5];
export const MIN_PRICE_LIMIT = 0.1;
export const MAX_PRICE_LIMIT = 20;

export function isPriceLimitValid(percent: number) {
  return percent >= MIN_PRICE_LIMIT && percent <= MAX_PRICE_LIMIT;
}

export function toBasisPoints(percent: number) {
  return Math.round(percent * 100);
}

const MAX_SHORT_MEMO_LENGTH = 80;
// with 4 digits the rounded limit is lower by less than 0.1%
const MIN_LIMIT_DIGITS = 4;

/** Coins of UTXO chains are sent with a memo of up to 80 bytes. Trade and secured assets are sent on THORChain, where it can be longer */
export function hasShortMemo({ chain, type }: AnyAsset) {
  return type === AssetType.NATIVE && ['BTC', 'LTC', 'BCH', 'DOGE', 'ZEC'].includes(chain);
}

/**
 * Adds the limit to a memo in which it does not fit with all its digits, e.g. next to a long bc1p address.
 * The last digits are replaced with an exponent (123456 -> 1234e2), which THORChain understands.
 * Returns null when even the shortest limit is too long.
 */
export function addShortPriceLimit(memo: string, expectedOutput: bigint, toleranceBps: number) {
  const [action, asset, destination, limits = '', ...rest] = memo.split(':');
  const streaming = limits.match(/\/.*/)?.[0] ?? '';
  const limit = (expectedOutput * BigInt(10000 - toleranceBps) / 10000n).toString();
  for (let cut = 0; cut === 0 || limit.length - cut >= MIN_LIMIT_DIGITS; cut++) {
    const shortLimit = cut ? `${limit.slice(0, -cut)}e${cut}` : limit;
    const result = [action, asset, destination, `${shortLimit}${streaming}`, ...rest].join(':');
    if (result.length <= MAX_SHORT_MEMO_LENGTH) {
      return result;
    }
  }
  return null;
}

/**
 * Reads the limit from a memo of a swap: =:ASSET:DESTINATION:LIMIT/INTERVAL/QUANTITY
 * THORChain compares it with the amount left after the outbound fee, so it is what the user really gets.
 */
export function readPriceLimit(memo: string) {
  const limits = memo.split(':')[3] ?? '';
  const limit = Number(limits.split('/')[0]); // it can be written in the scientific notation
  return {
    /** Integer with 8 decimals, zero when there is no limit */
    minOutput: limit > 0 ? BigInt(Math.floor(limit)) : 0n,
    /** THORChain checks the limit for every part separately, so only some of them can be refunded */
    isInParts: limits.includes('/')
  };
}
