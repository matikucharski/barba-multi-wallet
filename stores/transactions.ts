import { defineStore } from 'pinia';
import type { ThorchainTransaction } from '~/types';
import { fetchTransactions, fetchTransactionsCount, type TransactionFilter, TRANSACTIONS_PER_PAGE } from '~/util/transactions';
import { fetchUsdPrice } from '~/util/usdPrices';

// only the latest request can change the list, a response to an older one (other page, filter or wallet) is ignored
let lastRequestId = 0;

/** One page of THORChain transactions of the wallet. They are always fetched, so nothing is kept in localStorage. */
export const useTransactionsStore = defineStore('transactions', {
  state: () => ({
    transactions: [] as ThorchainTransaction[],
    filter: 'all' as TransactionFilter,
    /** Counted from 0 */
    page: 0,
    /** Midgard has no page numbers: every page returns a token of the next one. The first page does not need it. */
    pageTokens: [undefined] as (string | undefined)[],
    /** null when Midgard is not able to count transactions */
    totals: {} as Partial<Record<TransactionFilter, number | null>>,
    isLoading: false,
    hasError: false
  }),
  actions: {
    /** Loads the latest transactions. */
    async loadTransactions(filter?: TransactionFilter) {
      const newFilter = filter ?? this.filter;
      if (newFilter !== this.filter || this.page > 0) {
        this.transactions = [];
      }
      this.filter = newFilter;
      this.page = 0;
      this.pageTokens = [undefined];
      this.loadTotal(); // it can be much slower than the page, so nothing waits for it
      await this.loadPage(0);
    },
    async loadPage(page: number) {
      const { thorAddress } = useWalletStore();
      if (!thorAddress) {
        return;
      }
      lastRequestId += 1;
      const requestId = lastRequestId;
      this.isLoading = true;
      this.hasError = false;
      try {
        const { transactions, nextPageToken } = await fetchTransactions(thorAddress, this.filter, this.pageTokens[page]);
        if (requestId !== lastRequestId) {
          return;
        }
        if (page > 0 && transactions.length === 0) {
          this.pageTokens = this.pageTokens.slice(0, page); // the previous page was full, but it was the last one
          return;
        }
        this.transactions = transactions;
        this.page = page;
        this.pageTokens = [...this.pageTokens.slice(0, page + 1), ...(nextPageToken ? [nextPageToken] : [])];
        this.loadUsdValues(); // the list is shown without waiting for them
      } catch (error) {
        // eslint-disable-next-line no-console
        console.log('Error fetching transactions =>', error);
        if (requestId === lastRequestId) {
          this.hasError = true;
        }
      } finally {
        if (requestId === lastRequestId) {
          this.isLoading = false;
        }
      }
    },
    /** Updates the current page. A page which is just being loaded is not interrupted. */
    async refreshPage() {
      if (!this.isLoading) {
        await this.loadPage(this.page);
      }
    },
    async loadUsdValues() {
      // nothing was moved by a failed transaction
      const transactions = this.transactions.filter(({ status }) => status !== 'failed');
      await Promise.all(transactions.flatMap(transaction => [...transaction.spent, ...transaction.received].map(async (coin) => {
        const price = await fetchUsdPrice(coin.asset, transaction);
        coin.usdValue = price && price * Number(coin.amount) / 1e8;
      })));
    },
    async loadTotal() {
      const walletStore = useWalletStore();
      const { thorAddress } = walletStore;
      const { filter } = this;
      if (!thorAddress) {
        return;
      }
      try {
        const total = await fetchTransactionsCount(thorAddress, filter);
        if (thorAddress === walletStore.thorAddress) {
          this.totals[filter] = total;
        }
      } catch (error) {
        // the list works without it
        // eslint-disable-next-line no-console
        console.log('Error counting transactions =>', error);
      }
    },
    clear() {
      lastRequestId += 1;
      this.$reset();
    }
  },
  getters: {
    isAnyPendingTransaction: state => state.transactions.some(({ status }) => status === 'pending'),
    hasNextPage: state => state.pageTokens.length > state.page + 1,
    pageCount: (state) => {
      const total = state.totals[state.filter];
      return total ? Math.ceil(total / TRANSACTIONS_PER_PAGE) : null;
    }
  }
});
