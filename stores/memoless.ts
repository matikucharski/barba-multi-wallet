import { defineStore } from 'pinia';
import { assetToString } from '@xchainjs/xchain-util';
import type { MemolessSwap, MemolessSwapStatus } from '~/types';
import { getMemolessDeposit, getMemolessSwapUpdate, type MemolessQuote } from '~/util/memolessSwap';

const finalStatuses: MemolessSwapStatus[] = ['done', 'refunded', 'expired', 'failed'];

/**
 * THORChain keeps memos, references and deposits, so only data needed to find them again is stored here.
 * Losing it does not stop a swap which the deposit was already sent for.
 */
export const useMemolessStore = defineStore('memoless', {
  state: () => ({
    swaps: [] as MemolessSwap[]
  }),
  actions: {
    addSwap(registrationHash: string, quote: MemolessQuote) {
      this.swaps.unshift({
        registrationHash,
        ownerAddress: useWalletStore().thorAddress,
        createdAt: Date.now(),
        status: 'registering',
        fromAsset: assetToString(quote.fromAsset),
        toAsset: assetToString(quote.toAsset),
        amount: quote.amount.toString(),
        expectedOutput: quote.expectedOutput.toString(),
        minOutput: quote.minOutput.toString(),
        destinationAddress: quote.destinationAddress,
        refundAddress: quote.refundAddress,
        memo: quote.memo
      });
    },
    updateSwap(registrationHash: string, update: Partial<MemolessSwap>) {
      // the wallet could be forgotten while the request was pending
      const swap = this.swaps.find(item => item.registrationHash === registrationHash);
      if (swap) {
        Object.assign(swap, update);
      }
    },
    async refreshSwap(swap: MemolessSwap) {
      if (!finalStatuses.includes(swap.status)) {
        this.updateSwap(swap.registrationHash, await getMemolessSwapUpdate(swap));
      }
    },
    /** Address and amount are never stored: they are confirmed by THORChain each time they are shown. */
    async getDeposit(swap: MemolessSwap) {
      const deposit = await getMemolessDeposit(swap);
      this.updateSwap(swap.registrationHash, { expiresAtHeight: deposit.expiresAtHeight });
      return deposit;
    }
  },
  getters: {
    walletSwaps: (state) => {
      const { thorAddress } = useWalletStore();
      return state.swaps.filter(swap => swap.ownerAddress === thorAddress);
    }
  },
  persist: {
    key: 'memoless-swaps',
    storage: piniaPluginPersistedstate.localStorage()
  }
});
