import { defineStore } from 'pinia';
import type { AnyAsset } from '@xchainjs/xchain-util';
import type { SentSwap } from '~/types';
import { fetchSwap } from '~/util/transactions';

export const useSwapStore = defineStore('swap', {
  state: () => ({
    swapInputAsset: null as AnyAsset,
    /** Shown instead of the swap form */
    sentSwap: null as SentSwap | null
  }),
  actions: {
    async refreshSwap() {
      const swap = this.sentSwap;
      try {
        const result = await fetchSwap(swap.hash);
        // the swap could be replaced or finished before the response
        if (swap !== this.sentSwap || !this.isSwapInProgress || result?.status === swap.result?.status) {
          return;
        }
        swap.result = result;
      } catch (error) {
        // it does not stop the swap and the next request can be successful
        // eslint-disable-next-line no-console
        console.log('Error checking swap =>', error);
        return;
      }
      // coins were taken from the wallet or came to it
      const transactionsStore = useTransactionsStore();
      useWalletStore().fetchAllBalances();
      transactionsStore.refreshPage();
      transactionsStore.loadTotal();
    }
  },
  getters: {
    swapStatus: ({ sentSwap }) => {
      const status = sentSwap?.result?.status;
      return status === 'pending' ? 'swapping' : status ?? 'confirming';
    },
    isSwapInProgress(): boolean {
      return !!this.sentSwap && ['confirming', 'swapping'].includes(this.swapStatus);
    }
  }
});
