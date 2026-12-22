import { defineStore } from 'pinia';
import type { AnyAsset } from '@xchainjs/xchain-util';
import { thorchainQuery } from '~/api/thorchainMidgard';

// trade, secured and synth assets use the pool of their L1 asset
function getPoolName({ chain, symbol }: { chain: string, symbol: string }) {
  return `${chain}.${symbol}`.toUpperCase();
}

export const usePoolsStore = defineStore('pools', {
  state: () => ({
    inactivePools: [] as string[]
  }),
  actions: {
    /**
     * Called once, when the wallet is opened: THORChain changes statuses of pools only every few days.
     * When it fails no pool is treated as inactive. Every swap is checked by THORChain anyway.
     */
    async fetchInactivePools() {
      try {
        const pools = await thorchainQuery.thorchainCache.getPools();
        this.inactivePools = Object.values(pools).filter(pool => !pool.isAvailable()).map(pool => getPoolName(pool.asset));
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
    }
  }
});
