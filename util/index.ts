import { AssetRuneNative, RUNE_DECIMAL, THORChain } from '@xchainjs/xchain-thorchain';
import { AssetDOGE, DOGE_DECIMAL, DOGEChain } from '@xchainjs/xchain-doge';
import { AssetLTC, LTC_DECIMAL, LTCChain } from '@xchainjs/xchain-litecoin';
import { AssetBCH, BCH_DECIMAL, BCHChain } from '@xchainjs/xchain-bitcoincash';
import { AssetETH, ETH_GAS_ASSET_DECIMAL, ETHChain } from '@xchainjs/xchain-ethereum';
import { AssetBTC, BTC_DECIMAL, BTCChain } from '@xchainjs/xchain-bitcoin';
import { AssetBSC, BSC_GAS_ASSET_DECIMAL, BSCChain } from '@xchainjs/xchain-bsc';
import { AssetAVAX, AVAX_DECIMAL, AVAXChain } from '@xchainjs/xchain-avax';
import { type AnyAsset, AssetType, type Chain, eqAsset } from '@xchainjs/xchain-util';
import { useMidgardStore } from '~/stores/midgard';

/**
 * Get chain which the asset is kept on. Synth, trade and secured assets are kept on THORChain,
 * so for them it is not the same as asset.chain (which is a chain of the underlying L1 asset).
 */
export function getChainForAsset(asset: AnyAsset) {
  return [AssetType.SYNTH, AssetType.TRADE, AssetType.SECURED].includes(asset.type) ? THORChain : asset.chain;
}

/**
 * Get main asset for chain - you need asset to make transaction on given chain
 * @type {Chain}
 * @return asset for given chain
 */
/** Trade, secured and synth assets use the pool of their L1 asset. */
export function getPoolName({ chain, symbol }: { chain: string, symbol: string }) {
  return `${chain}.${symbol}`.toUpperCase();
}

export function getChainAsset(chain: Chain) {
  switch (chain) {
    case BSCChain:
      return AssetBSC;
    case BTCChain:
      return AssetBTC;
    case ETHChain:
      return AssetETH;
    case THORChain:
      return AssetRuneNative;
    case BCHChain:
      return AssetBCH;
    case LTCChain:
      return AssetLTC;
    case DOGEChain:
      return AssetDOGE;
    case AVAXChain:
      return AssetAVAX;
  }
}

export function isChainAsset(asset: AnyAsset) {
  const chainAsset = getChainAsset(getChainForAsset(asset));
  // THORChain account can keep tokens with a denom which does not translate to any known chain
  return !!chainAsset && eqAsset(chainAsset, asset);
}

export function getChainAssetForAsset(asset: AnyAsset) {
  return getChainAsset(getChainForAsset(asset));
}

export function isChainUTXOChain(chain: Chain) {
  // @ts-ignore
  return [BTCChain, BCHChain, LTCChain, DOGEChain].includes(chain);
}

export function isAssetUTXOChain(asset: AnyAsset) {
  // @ts-ignore
  return [BTCChain, BCHChain, LTCChain, DOGEChain].includes(getChainForAsset(asset));
}

export async function getDecimalsForAsset(asset: AnyAsset): Promise<number> {
  const midgardStore = useMidgardStore();
  const chain = getChainForAsset(asset);
  if (chain === THORChain) { return RUNE_DECIMAL; }
  if (chain === BTCChain) { return BTC_DECIMAL; }
  if (chain === BCHChain) { return BCH_DECIMAL; }
  if (chain === LTCChain) { return LTC_DECIMAL; }
  if (chain === DOGEChain) { return DOGE_DECIMAL; }
  if (chain === ETHChain) {
    if (eqAsset(asset, AssetETH)) {
      return ETH_GAS_ASSET_DECIMAL;
    }
    const decimals = await midgardStore.getDecimalForAsset(asset);
    return decimals > 0 ? decimals : ETH_GAS_ASSET_DECIMAL;
  }
  if (chain === AVAXChain) {
    if (eqAsset(asset, AssetAVAX)) {
      return AVAX_DECIMAL;
    }
    return midgardStore.getDecimalForAsset(asset);
  }
  if (chain === BSCChain) {
    if (eqAsset(asset, AssetBSC)) {
      return BSC_GAS_ASSET_DECIMAL;
    }
    return midgardStore.getDecimalForAsset(asset);
  }
}

export function getDecimalsForAssetSync(asset: AnyAsset): number {
  const midgardStore = useMidgardStore();
  const chain = getChainForAsset(asset);
  if (chain === THORChain) { return RUNE_DECIMAL; }
  if (chain === BTCChain) { return BTC_DECIMAL; }
  if (chain === BCHChain) { return BCH_DECIMAL; }
  if (chain === LTCChain) { return LTC_DECIMAL; }
  if (chain === DOGEChain) { return DOGE_DECIMAL; }
  if (chain === ETHChain) {
    if (eqAsset(asset, AssetETH)) {
      return ETH_GAS_ASSET_DECIMAL;
    }
    const decimals = midgardStore.getDecimalForAssetSync(asset);
    return decimals > 0 ? decimals : ETH_GAS_ASSET_DECIMAL;
  }
  if (chain === AVAXChain) {
    if (eqAsset(asset, AssetAVAX)) {
      return AVAX_DECIMAL;
    }
    return midgardStore.getDecimalForAssetSync(asset);
  }
  if (chain === BSCChain) {
    if (eqAsset(asset, AssetBSC)) {
      return BSC_GAS_ASSET_DECIMAL;
    }
    return midgardStore.getDecimalForAssetSync(asset);
  }
}

export const chainFullNameMap = {
  THOR: 'Thorchain',
  BTC: 'Bitcoin',
  BCH: 'Bitcoin Cash',
  LTC: 'Litecoin',
  DOGE: 'Doge',
  AVAX: 'Avalanche'
} as Record<Chain, string>;

export { AssetBSC, AssetBTC, AssetETH, AssetRuneNative, AssetBCH, AssetLTC, AssetDOGE, AssetAVAX };