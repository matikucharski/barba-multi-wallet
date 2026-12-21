import { defineStore } from 'pinia';
import { assetFromString, assetToString } from '@xchainjs/xchain-util';
import type { Swap } from '@xchainjs/xchain-thorchain-query';
import { thorchainQuery } from '~/api/thorchainMidgard';
import type {
  ThorchainTransaction, ThorchainTransactionParsed
} from '~/types';
// import { getDecimalsForAssetSync } from '~/util';

export const useTransactionsStore = defineStore('transactions', {
  state: () => ({
    transactions: [] as ThorchainTransaction[],
    transactionsCount: 0
  }),
  actions: {
    async getTransactions() {
      const walletStore = useWalletStore();
      const swapHistory = await thorchainQuery.getSwapHistory({ addresses: [walletStore.thorAddress] });
      this.$patch({
        // Midgard returns -1 when the total count is not available
        transactionsCount: swapHistory.count >= 0 ? swapHistory.count : swapHistory.swaps.length,
        transactions: swapHistory.swaps.slice(0, 6).map((swap: Swap) => { // take 6 last transactions
          return {
            status: swap.status,
            inputAsset: assetToString(swap.fromAsset),
            outputAsset: assetToString(swap.toAsset),
            date: swap.date,
            txHash: swap.inboundTx.hash,
            inputAmount: swap.inboundTx.amount.assetAmountFixedString(),
            outputAmount: swap.status !== 'pending' ? swap?.outboundTx.amount.assetAmountFixedString() : null
          };
        })
      });
    }
    /* async refreshTxStatus(txId: string) {
      try {
        const txProgress = await thorchainCheckTx.checkTxProgress(txId);
        // eslint-disable-next-line no-console
        console.log('%c MATIdebug: ', 'background: #222; color: #bada55', txProgress);
        if (txProgress.swapInfo) {
          let status = 'pending' as WalletTransactionStatus;
          let amountBaseOut = null as string | null;
          let cryptoOut = null as string | null;
          if (txProgress.swapInfo.status === 'Complete') {
            status = 'success';
          } else if (txProgress.swapInfo.status === 'Complete_Refunded') {
            status = 'reverted';
          } else if (txProgress.swapInfo.status === 'Complete_Below_Dust') {
            status = 'success';
          }
          if (txProgress.swapInfo.actualAmountOut) {
            amountBaseOut = txProgress.swapInfo.actualAmountOut.baseAmount.amount().toString() as string;
            cryptoOut = assetToString(txProgress.swapInfo.actualAmountOut.asset);
          }
          /!* this.$patch((state) => {
            const txObject = state.transactions.find(t => t.txId === txId);
            txObject.status = status;
            txObject.amountBaseOut = amountBaseOut;
            if (cryptoOut) {
              txObject.cryptoOut = cryptoOut;
            }
          }); *!/
        }
      } catch (err) {
        // eslint-disable-next-line no-console
        console.log('%c ERROR: ', 'background: #222; color: #bada55', err);
      }
    } */
  },
  getters: {
    isAnyPendingTransaction: (state) => {
      return !!state.transactions.find(t => t.status === 'pending');
    },
    getAllPendingTransactions: (state) => {
      return state.transactions.filter(t => t.status === 'pending');
    },
    getParsedTransactions: (state): ThorchainTransactionParsed[] => {
      return state.transactions.map((transaction) => {
        const assetIn = assetFromString(transaction.inputAsset);
        const assetOut = assetFromString(transaction.outputAsset);
        // const decimalIn = getDecimalsForAssetSync(assetIn);
        // const decimalOut = getDecimalsForAssetSync(assetOut);

        return {
          txId: transaction.txHash,
          status: transaction.status,
          createdAt: transaction.date,
          assetIn,
          assetOut,
          amountIn: transaction.inputAmount, // formatBaseAsAssetAmount({ amount: baseAmount(transaction.inputAmount, decimalIn) }),
          amountOut: transaction.outputAmount // ? formatBaseAsAssetAmount({ amount: baseAmount(transaction.outputAmount, decimalOut) }) : null
        };
      });
    },
    numberOfTransactions: state => state.transactionsCount
  },
  persist: {
    key: 'wallet-transactions',
    storage: piniaPluginPersistedstate.localStorage()
  }
});