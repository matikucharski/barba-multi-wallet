import { defineStore } from 'pinia';
import {
  type AnyAsset,
  baseAmount,
  assetToString,
  AssetType,
  baseToAsset,
  type Chain,
  assetFromString
} from '@xchainjs/xchain-util';
import { getClientForChain, getTradingAssetsBalance } from '~/util/walletUtils';
import type { Balance, Keystore, ParsedBalance } from '~/types';
import { getChainForAsset, isChainAsset } from '~/util';

// affiliate fee (in basis points) used until the discount for the wallet address is known
function getDefaultAffiliateFee() {
  return useRuntimeConfig().public.affiliateBps || 50;
}

// eslint-disable-next-line no-console
console.log('init wallet store');

type AddressPrefixesType = 'thorAddress';

// THORChain is needed also when it is hidden in settings, because the wallet does all swaps through it
function withThorchain(chains: Chain[]): Chain[] {
  return [...new Set(['THOR', ...chains])];
}

export const useWalletStore = defineStore('wallet', {
  state: () => ({
    isSignedIn: false,
    keystore: null as null | Keystore,
    affFee: getDefaultAffiliateFee(),
    thorAddress: null as string,
    bchAddress: null as string,
    btcAddress: null as string,
    ltcAddress: null as string,
    dogeAddress: null as string,
    mayaAddress: null as string,
    // TODO - create initial Balance with base asset and 0 amount
    thorBalances: [] as Balance[],
    bchBalances: [] as Balance[],
    btcBalances: [] as Balance[],
    ltcBalances: [] as Balance[],
    dogeBalances: [] as Balance[],
    isLoadingTHORBalance: false,
    isLoadingBCHBalance: false,
    isLoadingBTCBalance: false,
    isLoadingLTCBalance: false,
    isLoadingDOGEBalance: false,
    isLoadingMayaBalance: false,
    isLoadingBalances: false,
    errorFetchingBalance: null as unknown,
    chainsToShow: ['THOR'] as Chain[]
  }),
  actions: {
    async purgeClient(chain: Chain) {
      const client = await getClientForChain(chain);
      return client.purgeClient();
    },
    async fetchSupportedAddresses(seed: string, walletIndex = 0) {
      const addresses = await Promise.all(withThorchain(this.chainsToShow).map(async (chain) => {
        const client = await getClientForChain(chain);
        client.setPhrase(seed);
        try {
          return [`${chain.toLowerCase()}Address`, await client.getAddressAsync(walletIndex)];
        } finally {
          client.purgeClient(); // the seed must not stay in memory, also when another chain fails
        }
      }));
      // all at once, because every change loads the transactions again
      this.$patch(Object.fromEntries(addresses));
    },
    async fetchChainBalance(chain: Chain) {
      this.$patch({ [`isLoading${chain.toUpperCase()}Balance`]: true });
      try {
        const client = await getClientForChain(chain);
        let tradingAssetsBalance = [] as Balance[];
        if (chain === 'THOR') {
          // @ts-ignore
          tradingAssetsBalance = (await getTradingAssetsBalance(this[`${chain.toLowerCase()}Address`])).map(b => ({
            asset: assetFromString(b.asset),
            amount: baseAmount(b.units)
          }));
        }
        // @ts-ignore
        const balance = await client.getBalance(this[`${chain.toLowerCase()}Address`]);
        this.$patch({
          [`${chain.toLowerCase()}Balances`]: [...balance, ...tradingAssetsBalance]
            .sort((balanceA, balanceB) => { // sort balance that chain asset is always on top. Rest is alphabetically sorted
              if (isChainAsset(balanceA.asset)) { return -1; }
              if (isChainAsset(balanceB.asset)) { return 1; }
              return balanceA.asset.ticker < balanceB.asset.ticker ? -1 : 1;
            })
        });
      } catch (error) {
        this.$patch({ errorFetchingBalance: error });
        // eslint-disable-next-line no-console
        console.log('fetchChainBalance error:', error);
      } finally {
        this.$patch({ [`isLoading${chain.toUpperCase()}Balance`]: false });
      }
    },
    async fetchAllBalances() {
      this.$patch({ isLoadingBalances: true });
      usePoolsStore().fetchPools(); // USD prices, balances are shown without waiting for them
      try {
        return await Promise.all(
          this.chainsToShow.map(chain => this.fetchChainBalance(chain))
        );
      } finally {
        this.$patch({ isLoadingBalances: false });
      }
    },
    async getAffiliateFeeDiscount() {
      if (this.thorAddress) {
        try {
          const affFeeBps = await $fetch(useRuntimeConfig().public.checkAdd, {
            query: {
              address: this.thorAddress
            }
          });
          this.$patch({ affFee: Number(affFeeBps) || 50 });
        } catch (e) {
          // eslint-disable-next-line no-console
          console.log('Error fetching aff fee', e);
          this.$patch({ affFee: 50 });
        }
      }
    },
    logout(keystore = null as null | Keystore) {
      // this.$dispose(); // TODO - check this
      useTransactionsStore().clear();
      useSwapStore().$reset();
      this.$patch({
        isSignedIn: false,
        keystore,
        affFee: getDefaultAffiliateFee(),
        thorAddress: null,
        bchAddress: null,
        btcAddress: null,
        ltcAddress: null,
        dogeAddress: null,
        mayaAddress: null,
        thorBalances: [],
        bchBalances: [],
        btcBalances: [],
        ltcBalances: [],
        dogeBalances: [],
        isLoadingTHORBalance: false,
        isLoadingBCHBalance: false,
        isLoadingBTCBalance: false,
        isLoadingLTCBalance: false,
        isLoadingDOGEBalance: false,
        isLoadingMayaBalance: false,
        isLoadingBalances: false,
        errorFetchingBalance: null
      });
    },
    logoutAndPersistKeystore() {
      useTransactionsStore().clear();
      useSwapStore().$reset();
      this.$patch({
        isSignedIn: false,
        affFee: getDefaultAffiliateFee(),
        thorAddress: null,
        bchAddress: null,
        btcAddress: null,
        ltcAddress: null,
        dogeAddress: null,
        mayaAddress: null,
        thorBalances: [],
        bchBalances: [],
        btcBalances: [],
        ltcBalances: [],
        dogeBalances: [],
        isLoadingTHORBalance: false,
        isLoadingBCHBalance: false,
        isLoadingBTCBalance: false,
        isLoadingLTCBalance: false,
        isLoadingDOGEBalance: false,
        isLoadingMayaBalance: false,
        isLoadingBalances: false,
        errorFetchingBalance: null
      });
    },
    forgetWallet() {
      // drops the keystore together with addresses and balances
      this.logout();
      // the history of memoless swaps belongs to the forgotten wallet and is persisted in localStorage, so it has to be purged too
      useMemolessStore().$reset();
    }
  },
  getters: {
    getLoadingChainBalance(state) {
      return (chain: Chain): boolean => {
        // @ts-ignore
        return state[`isLoading${chain.toUpperCase()}Balance`];
      };
    },
    getAddressForAsset(state) {
      return (asset: AnyAsset): string => {
        const prefix = getChainForAsset(asset).toLowerCase();
        return state[`${prefix}Address` as AddressPrefixesType];
      };
    },
    getAddressForChain(state) {
      return (chain: Chain): string => {
        const prefix = chain.toLowerCase();
        return state[`${prefix}Address` as AddressPrefixesType];
      };
    },
    /** Addresses of chains enabled in settings and of THORChain */
    getEnabledAddresses: (state): string[] => {
      return withThorchain(state.chainsToShow).map(chain => state[`${chain.toLowerCase()}Address` as AddressPrefixesType]).filter(address => !!address);
    },
    getAssetsFromThorBalance: (state) => {
      return state.thorBalances.map(balance => balance.asset);
    },
    getTradeAssetsFromBalance: (state) => {
      return state.thorBalances.filter(balance => balance.asset.type === AssetType.TRADE).map(balance => balance.asset);
    },
    getSecuredAssetsFromBalance: (state) => {
      return state.thorBalances.filter(balance => balance.asset.type === AssetType.SECURED).map(balance => balance.asset);
    },
    // For now that would be main assets of integrated chains
    getAssetsForDepositToTradingAccountFromBalance: (state) => {
      // first it gets all connected chains and gets native tokens for them
      return state.chainsToShow.filter(chain => chain !== 'THOR').map((chain: Chain) =>
        // @ts-ignore
        state[`${chain.toLowerCase()}Balances`]
          .find((balance: Balance) => balance.asset.type === AssetType.NATIVE)).filter(balance => balance?.asset).map(balance => balance.asset);
    },
    getAssetsFromBalance: (state) => {
      return (chain: Chain): AnyAsset[] => {
        // @ts-ignore
        return state[`${chain.toLowerCase()}Balances`].map(balance => balance.asset);
      };
    },
    getParsedThorBalance: (state) => {
      return state.thorBalances.map((balance) => {
        return {
          assetString: assetToString(balance.asset),
          assetStringShort: `${balance.asset.chain}.${balance.asset.ticker}`,
          assetType: balance.asset.type,
          asset: balance.asset,
          amount: baseToAsset(balance.amount).amount().toNumber()
        } as ParsedBalance;
      });
    },
    getParsedChainBalance: (state) => {
      return (chain: Chain): ParsedBalance[] => {
        // @ts-ignore
        return state[`${chain.toLowerCase()}Balances`].map((balance) => {
          return {
            assetString: assetToString(balance.asset),
            assetStringShort: `${balance.asset.chain}.${balance.asset.ticker}`,
            assetType: balance.asset.type,
            asset: balance.asset,
            amountRaw: balance.amount,
            amount: baseToAsset(balance.amount).amount().toNumber()
          } as ParsedBalance;
        });
      };
    },
    getParsedAllBalances: (state) => {
      return [].concat(...state.chainsToShow.map((chain) => {
        // @ts-ignore
        return state[`${chain.toLowerCase()}Balances`].map((balance) => {
          return {
            assetString: assetToString(balance.asset),
            assetStringShort: `${balance.asset.chain}.${balance.asset.ticker}`,
            assetType: balance.asset.type,
            asset: balance.asset,
            amountRaw: balance.amount,
            amount: baseToAsset(balance.amount).amount().toNumber()
          } as ParsedBalance;
        });
      }));
    }
  },
  persist: {
    pick: ['keystore', 'chainsToShow'],
    key: 'portfel-storage',
    storage: piniaPluginPersistedstate.localStorage()
  }
});
// 'isSignedIn', 'thorAddress', 'bchAddress', 'btcAddress', 'ltcAddress', 'dogeAddress'