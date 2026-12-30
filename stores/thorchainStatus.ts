import { defineStore } from 'pinia';
import type { AnyAsset } from '@xchainjs/xchain-util';
import { fetchThorchainStatus, isActionPaused, isEverythingPaused, type ThorchainAction, type ThorchainStatus, ThorchainStatusError } from '~/util/thorchainStatus';

/** unavailable - nothing can be done on THORChain */
export type ThorchainHealth = 'working' | 'paused' | 'unavailable';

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
    /** The status could not be refreshed */
    hasFailed: false,
    /** It has failed because no node has responded */
    isUnresponsive: false
  }),
  actions: {
    /**
     * Called when a page is opened or the user comes back to it, never on an interval, to save requests to THORChain.
     * When it fails the previous data stays, so at the beginning nothing is treated as paused.
     * Every transaction is checked by THORChain anyway.
     */
    async fetchStatus({ force = false } = {}) {
      if (!this.isLoading && (force || this.hasFailed || Date.now() - this.updatedAt >= MAX_AGE_MS)) {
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
        this.isUnresponsive = false;
      } catch (error) {
        this.hasFailed = true;
        this.isUnresponsive = error instanceof ThorchainStatusError && error.isUnresponsive;
        // eslint-disable-next-line no-console
        console.log('Error fetching THORChain status =>', error);
      } finally {
        this.isLoading = false;
      }
    }
  },
  getters: {
    pausedChains: state => state.status?.chains.filter(({ paused }) => paused.length > 0) ?? [],
    /** Null until it is known */
    health(state): ThorchainHealth | null {
      // no node responds, or none of them makes new blocks, or everything is paused
      if (state.isUnresponsive || state.isStalled || (state.status && isEverythingPaused(state.status))) {
        return 'unavailable';
      }
      if (!state.status) {
        return null;
      }
      return state.status.network.length || this.pausedChains.length || state.status.assets.length ? 'paused' : 'working';
    },
    isPaused: (state) => {
      return (action: ThorchainAction, asset?: AnyAsset): boolean => {
        // no transaction is processed when THORChain has stopped
        return state.isStalled || (!!state.status && isActionPaused(state.status, action, asset));
      };
    }
  }
});
