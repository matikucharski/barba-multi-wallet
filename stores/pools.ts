import { defineStore } from 'pinia';
import type { AnyAsset } from '@xchainjs/xchain-util';
import type { LiquidityPool } from '@xchainjs/xchain-thorchain-query';
import { thorchainQuery } from '~/api/thorchainMidgard';
import { AssetRuneNative, getPoolName } from '~/util';

/**
 * Prices of all assets in USD (TOR is the USD of THORChain).
 * RUNE has no pool, but THORChain counts prices of pools from the price of RUNE, so it can be counted back from any of them.
 * The deepest pool is used, because its price has the smallest rounding error. This way one request is enough.
 * Nobody can trade in inactive pools, so their prices are far from the truth and they are skipped.
 */
function getUsdPrices(activePools: LiquidityPool[]): Record<string, number> {
  const getPrice = (pool: LiquidityPool) => Number(pool.thornodeDetails.asset_tor_price) / 1e8;
  const prices = activePools.map(pool => [getPoolName(pool.asset), getPrice(pool)] as [string, number]);
  if (activePools.length) {
    const deepestPool = activePools.reduce((deepest, pool) => pool.runeBalance.gt(deepest.runeBalance) ? pool : deepest);
    prices.push([getPoolName(AssetRuneNative), getPrice(deepestPool) * deepestPool.assetToRuneRatio.toNumber()]);
  }
  return Object.fromEntries(prices.filter(([, price]) => price > 0)); // it can be also NaN
}

export const usePoolsStore = defineStore('pools', {
  state: () => ({
    inactivePools: [] as string[],
    /** By the name of the pool, use getUsdPrice to read it */
    usdPrices: {} as Record<string, number>
  }),
  actions: {
    /**
     * Called only when balances are loaded or refreshed, never on an interval, to save requests to THORChain.
     * When it fails the previous data stays, so at the beginning no pool is treated as inactive.
     * Every swap is checked by THORChain anyway.
     */
    async fetchPools() {
      try {
        const pools = Object.values(await thorchainQuery.thorchainCache.getPools());
        this.inactivePools = pools.filter(pool => !pool.isAvailable()).map(pool => getPoolName(pool.asset));
        this.usdPrices = getUsdPrices(pools.filter(pool => pool.isAvailable()));
      } catch (error) {
        // eslint-disable-next-line no-console
        console.log('Error fetching pools =>', error);
      }
    }
  },
  getters: {
    /** Assets with an inactive pool can not be swapped, but they still can be sent or withdrawn. */
    isPoolInactive: (state) => {
      return (asset?: AnyAsset) => !!asset && state.inactivePools.includes(getPoolName(asset));
    },
    /** Returns undefined when the price is not known, for example for tokens without a pool. */
    getUsdPrice: (state) => {
      return (asset: AnyAsset): number | undefined => state.usdPrices[getPoolName(asset)];
    }
  }
});
