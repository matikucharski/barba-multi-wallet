import { describe, expect, it } from 'vitest';
import { assetFromStringEx, assetToString, isTradeAsset } from '@xchainjs/xchain-util';
import { getChainForAsset, isChainAsset } from '~/util';
import { allAssets, assetsForTrading } from '~/util/whitelistedAssets';

describe('getChainForAsset', () => {
  it.each([
    ['native', 'BTC.BTC', 'BTC'],
    ['RUNE', 'THOR.RUNE', 'THOR'],
    ['synth', 'BTC/BTC', 'THOR'],
    ['trade', 'BTC~BTC', 'THOR'],
    // a wrong chain here means that sending the secured asset would send the real BTC instead
    ['secured', 'BTC-BTC', 'THOR'],
    ['secured token', 'ETH-USDC-0XA0B86991C6218B36C1D19D4A2E9EB0CE3606EB48', 'THOR']
  ])('returns the chain which keeps the balance of %s asset', (_type, asset, chain) => {
    expect(getChainForAsset(assetFromStringEx(asset))).toBe(chain);
  });
});

describe('isChainAsset', () => {
  it('recognizes only the main asset of the chain', () => {
    expect(isChainAsset(assetFromStringEx('BTC.BTC'))).toBe(true);
    expect(isChainAsset(assetFromStringEx('THOR.RUNE'))).toBe(true);
    expect(isChainAsset(assetFromStringEx('BTC-BTC'))).toBe(false);
    expect(isChainAsset(assetFromStringEx('BTC~BTC'))).toBe(false);
  });

  it('does not throw for assets of chains which the wallet does not know', () => {
    expect(isChainAsset(assetFromStringEx('SOL-SOL'))).toBe(false);
    expect(isChainAsset(assetFromStringEx('TRON-TRX'))).toBe(false);
  });
});

describe('assets offered for a swap', () => {
  it('a trade asset can be swapped only to RUNE and other trade assets', () => {
    // THORChain refuses everything else, e.g. L1 stablecoins
    expect(assetsForTrading.filter(asset => !isTradeAsset(asset)).map(asset => assetToString(asset))).toEqual(['THOR.RUNE']);
  });

  it('RUNE can be swapped to L1 stablecoins', () => {
    const assets = allAssets.map(asset => assetToString(asset));

    expect(assets).toEqual(expect.arrayContaining([
      'AVAX.USDC-0XB97EF9EF8734C71904D8002F8B6BC66DD9C48A6E',
      'BSC.USDT-0X55D398326F99059FF775485246999027B3197955'
    ]));
    expect(new Set(assets).size).toBe(assets.length);
  });
});
