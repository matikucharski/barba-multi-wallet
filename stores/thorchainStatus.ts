import { defineStore } from 'pinia';
import type { AnyAsset } from '@xchainjs/xchain-util';
import { fetchThorchainStatus, isActionPaused, type ThorchainAction, type ThorchainStatus } from '~/util/thorchainStatus';

// pauses last for hours and the gateway caches mimir for about 2 minutes, so there is no reason to ask more often
const MAX_AGE_MS = 5 * 60 * 1000;

let lastRequest: Promise<void> = null;

export const useThorchainStatusStore = defineStore('thorchainStatus', {
  state: () => ({
    /** Null until it is known */
    status: null as ThorchainStatus | null,
    /** The last block of THORChain */
    height: null as number | null,
    /** THORChain does not make new blocks */
    isStalled: false,
    updatedAt: 0,
    isLoading: false,
    hasFailed: false
  }),
  actions: {
    /**
     * Called when a page is opened or the user comes back to it, never on an interval, to save requests to THORChain.
     * When it fails the previous data stays, so at the beginning nothing is treated as paused.
     * Every transaction is checked by THORChain anyway.
     */
    async fetchStatus({ force = false } = {}) {
      if (!this.isLoading && (force || Date.now() - this.updatedAt >= MAX_AGE_MS)) {
        lastRequest = this.requestStatus();
      }
      await lastRequest; // the one which is already made is new enough for everybody
    },
    async requestStatus() {
      this.isLoading = true;
      try {
        const { status, height, isStalled } = await fetchThorchainStatus();
        this.status = status;
        // a stop which is already known lasts until THORChain shows a newer block
        this.isStalled = isStalled ?? (this.isStalled && !!height && height <= this.height);
        this.height = height;
        this.updatedAt = Date.now();
        this.hasFailed = false;
      } catch (error) {
        this.hasFailed = true;
        // eslint-disable-next-line no-console
        console.log('Error fetching THORChain status =>', error);
      } finally {
        this.isLoading = false;
      }
    }
  },
  getters: {
    pausedChains: state => state.status?.chains.filter(({ paused }) => paused.length > 0) ?? [],
    isPaused: (state) => {
      return (action: ThorchainAction, asset?: AnyAsset): boolean => {
        // no transaction is processed when THORChain has stopped
        return state.isStalled || (!!state.status && isActionPaused(state.status, action, asset));
      };
    }
  }
});
