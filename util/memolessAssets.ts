import { type AnyAsset, assetFromStringEx, eqAsset } from '@xchainjs/xchain-util';
import { AssetRuneNative } from '~/util/thorClient';
import { getLayer1Asset } from '~/util/securedAssets';
import { whitelistedSecuredAssets } from '~/util/whitelistedAssets';

/**
 * Coins which can be sent to a THORChain vault with a plain transfer from any wallet.
 * Tokens (USDC, USDT...) must not be added here: vaults ignore plain token transfers unless THORChain turns on
 * EVMDirectERC20Inbound-<chain> in mimir, so such a deposit would be lost.
 */
export const memolessSourceAssets = [
  'BTC.BTC',
  'ETH.ETH',
  'BASE.ETH',
  'BSC.BNB',
  'AVAX.AVAX',
  'SOL.SOL',
  'XRP.XRP',
  'TRON.TRX',
  'LTC.LTC',
  'BCH.BCH',
  'DOGE.DOGE',
  'ZEC.ZEC'
].map(asset => assetFromStringEx(asset));

// THORChain makes the payout by itself, so every L1 asset can be received, tokens included
const memolessTargetAssets: AnyAsset[] = [AssetRuneNative, ...whitelistedSecuredAssets.map(getLayer1Asset)];

export function getMemolessTargetAssets(sourceAsset?: AnyAsset) {
  return memolessTargetAssets.filter(asset => !sourceAsset || !eqAsset(asset, sourceAsset));
}

/** Decimals of the amount which the reference is read from: THORChain uses 8 decimals, unless the coin has less. */
export function getReferenceDecimals({ chain }: AnyAsset) {
  return ['XRP', 'TRON'].includes(chain) ? 6 : 8;
}

/**
 * The reference has to be valid when THORChain finalises the deposit and not when it is sent,
 * so the deposit is not offered any more when less time than this is left.
 */
export function getDepositMarginSeconds({ chain }: AnyAsset) {
  const isSlowChain = ['BTC', 'LTC', 'BCH', 'DOGE', 'ZEC'].includes(chain);
  return isSlowChain ? 2 * 60 * 60 : 30 * 60;
}

const networkNames = {
  BTC: 'Bitcoin',
  ETH: 'Ethereum',
  BASE: 'Base',
  BSC: 'BNB Smart Chain',
  AVAX: 'Avalanche C-Chain',
  SOL: 'Solana',
  XRP: 'XRP Ledger',
  TRON: 'Tron',
  LTC: 'Litecoin',
  BCH: 'Bitcoin Cash',
  DOGE: 'Dogecoin',
  ZEC: 'Zcash',
  GAIA: 'Cosmos Hub',
  THOR: 'THORChain'
} as Record<string, string>;

export function getNetworkName({ chain }: { chain: string }) {
  return networkNames[chain] ?? chain;
}
