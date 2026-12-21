import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { assetToString, AssetType } from '@xchainjs/xchain-util';
import { capture, findEntry, replayNetwork } from '../helpers/replayNetwork';
import { useWalletStore } from '~/stores/wallet';
import { useTransactionsStore } from '~/stores/transactions';
import type { Keystore, ThorchainTransaction } from '~/types';

const keystore = { id: 'test-keystore', version: 1, meta: 'xchain-keystore' } as Keystore;
const transaction: ThorchainTransaction = {
  status: 'success',
  inputAsset: 'BTC~BTC',
  outputAsset: 'LTC~LTC',
  date: new Date('2026-12-21T12:00:00Z'),
  txHash: 'A1B2C3',
  inputAmount: '0.01',
  outputAmount: '10.79'
};

function persisted(key: string) {
  return JSON.parse(localStorage.getItem(key));
}

describe('wallet store', () => {
  let walletStore: ReturnType<typeof useWalletStore>;
  let transactionsStore: ReturnType<typeof useTransactionsStore>;

  beforeEach(() => {
    walletStore = useWalletStore();
    transactionsStore = useTransactionsStore();
    walletStore.$reset();
    transactionsStore.$reset();
    // a remembered, signed in wallet with swap history
    walletStore.$patch({ isSignedIn: true, keystore, thorAddress: capture.address });
    transactionsStore.$patch({ transactions: [transaction], transactionsCount: 1 });
  });

  describe('forgetWallet', () => {
    it('purges the transaction list together with its persisted copy', async () => {
      await nextTick();
      expect(persisted('wallet-transactions').transactions).toHaveLength(1);

      walletStore.forgetWallet();
      await nextTick();

      expect(transactionsStore.transactions).toEqual([]);
      expect(transactionsStore.transactionsCount).toBe(0);
      expect(transactionsStore.getParsedTransactions).toEqual([]);
      expect(persisted('wallet-transactions')).toEqual({ transactions: [], transactionsCount: 0 });
    });

    it('removes the keystore, addresses and balances', async () => {
      walletStore.forgetWallet();
      await nextTick();

      expect(walletStore.isSignedIn).toBe(false);
      expect(walletStore.keystore).toBeNull();
      expect(walletStore.thorAddress).toBeNull();
      expect(walletStore.thorBalances).toEqual([]);
      expect(persisted('portfel-storage').keystore).toBeNull();
    });
  });

  describe('logoutAndPersistKeystore', () => {
    it('keeps the remembered keystore and the transaction list', async () => {
      walletStore.logoutAndPersistKeystore();
      await nextTick();

      expect(walletStore.isSignedIn).toBe(false);
      expect(walletStore.thorAddress).toBeNull();
      expect(walletStore.keystore).toEqual(keystore);
      expect(transactionsStore.transactions).toHaveLength(1);
      expect(persisted('wallet-transactions').transactions).toHaveLength(1);
    });
  });

  describe('fetchChainBalance', () => {
    let network: ReturnType<typeof replayNetwork>;

    beforeEach(() => {
      network = replayNetwork();
    });
    afterEach(() => {
      network.restore();
    });

    it('loads THORChain balances together with the trade account', async () => {
      await walletStore.fetchChainBalance('THOR');

      expect(walletStore.errorFetchingBalance).toBeNull();
      expect(walletStore.isLoadingTHORBalance).toBe(false);
      expect(network.callsTo(`/thorchain/trade/account/${capture.address}`)).toHaveLength(1);

      const tradeAccount = findEntry('/thorchain/trade/account/').body as { asset: string, units: string }[];
      const tradeAssets = walletStore.getTradeAssetsFromBalance;
      expect(tradeAssets.map(asset => assetToString(asset)).sort()).toEqual(tradeAccount.map(balance => balance.asset).sort());
      expect(tradeAssets.every(asset => asset.type === AssetType.TRADE)).toBe(true);

      const recordedBtc = tradeAccount.find(balance => balance.asset === 'BTC~BTC');
      const btc = walletStore.getParsedChainBalance('THOR').find(balance => balance.assetString === 'BTC~BTC');
      expect(btc.amount).toBe(Number(recordedBtc.units) / 1e8);
      expect(btc.assetStringShort).toBe('BTC.BTC');
    });

    it('offers trade assets as swap input for the THOR chain', async () => {
      await walletStore.fetchChainBalance('THOR');

      const inputAssets = walletStore.getAssetsFromBalance('THOR').map(asset => assetToString(asset));
      expect(inputAssets).toContain('BTC~BTC');
      expect(inputAssets).toContain('LTC~LTC');
    });

    it('stores the error and stops loading when the node is not reachable', async () => {
      network.override('/thorchain/trade/account/', { message: 'bad gateway' }, 502);

      await walletStore.fetchChainBalance('THOR');

      expect(walletStore.errorFetchingBalance).toBeTruthy();
      expect(walletStore.isLoadingTHORBalance).toBe(false);
      expect(walletStore.thorBalances).toEqual([]);
    });
  });
});
