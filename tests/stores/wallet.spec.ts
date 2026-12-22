import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, watch } from 'vue';
import { assetFromStringEx, assetToString, AssetType } from '@xchainjs/xchain-util';
import { capture, findEntry, replayNetwork, securedAssetsCapture } from '../helpers/replayNetwork';
import { useWalletStore } from '~/stores/wallet';
import { useTransactionsStore } from '~/stores/transactions';
import type { Keystore, ThorchainTransaction } from '~/types';

const keystore = { id: 'test-keystore', version: 1, meta: 'xchain-keystore' } as Keystore;
const transaction: ThorchainTransaction = {
  id: 'A1B2C3-swap-0',
  type: 'swap',
  status: 'success',
  date: Date.parse('2026-12-21T12:00:00Z'),
  height: '29194685',
  spent: [{ asset: assetFromStringEx('BTC~BTC'), amount: '1000000' }],
  received: [{ asset: assetFromStringEx('LTC~LTC'), amount: '1079000000' }],
  networkFees: []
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
    // a remembered, signed in wallet with transactions
    walletStore.$patch({ isSignedIn: true, keystore, thorAddress: capture.address });
    transactionsStore.$patch({ transactions: [transaction], totals: { all: 1 } });
  });

  describe('forgetWallet', () => {
    it('purges the transaction list', () => {
      walletStore.forgetWallet();

      expect(transactionsStore.transactions).toEqual([]);
      expect(transactionsStore.totals).toEqual({});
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
    it('keeps the remembered keystore, but not the transactions, because another wallet can be opened next', async () => {
      walletStore.logoutAndPersistKeystore();
      await nextTick();

      expect(walletStore.isSignedIn).toBe(false);
      expect(walletStore.thorAddress).toBeNull();
      expect(walletStore.keystore).toEqual(keystore);
      expect(transactionsStore.transactions).toEqual([]);
    });
  });

  describe('addresses of enabled chains', () => {
    const TEST_SEED = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

    it('do not include chains disabled in settings', () => {
      walletStore.$patch({ btcAddress: 'bc1wallet', dogeAddress: 'Dwallet', chainsToShow: ['THOR', 'DOGE'] });
      expect(walletStore.getEnabledAddresses).toEqual([capture.address, 'Dwallet']);

      walletStore.$patch({ chainsToShow: ['THOR'] });
      expect(walletStore.getEnabledAddresses).toEqual([capture.address]);
    });

    it('include THORChain also when it is disabled', async () => {
      walletStore.$patch({ thorAddress: null, chainsToShow: ['DOGE'] });

      await walletStore.fetchSupportedAddresses(TEST_SEED);

      expect(walletStore.thorAddress).toMatch(/^thor1/);
      expect(walletStore.getEnabledAddresses).toEqual([walletStore.thorAddress, 'DBus3bamQjgJULBJtYXpEzDWQRwF5iwxgC']);

      const { thorClient } = await import('~/util/thorClient');
      await expect(thorClient.getAddressAsync()).rejects.toThrow();
    });

    it('do not leave the seed in any client, also when one of them fails', async () => {
      const { dogeClient } = await import('~/util/dogeClient');
      const { thorClient } = await import('~/util/thorClient');
      const failure = vi.spyOn(dogeClient, 'getAddressAsync').mockRejectedValueOnce(new Error('failed'));
      walletStore.$patch({ chainsToShow: ['THOR', 'DOGE'] });

      await expect(walletStore.fetchSupportedAddresses(TEST_SEED)).rejects.toThrow('failed');
      failure.mockRestore();

      await expect(thorClient.getAddressAsync()).rejects.toThrow();
      await expect(dogeClient.getAddressAsync()).rejects.toThrow();
    });

    it('change all at once, because every change loads the transactions again', async () => {
      walletStore.$patch({ thorAddress: null, chainsToShow: ['THOR', 'DOGE', 'LTC'] });
      const changes: string[] = [];
      const stop = watch(() => walletStore.getEnabledAddresses.join(), value => changes.push(value));

      await walletStore.fetchSupportedAddresses(TEST_SEED);
      await nextTick();
      stop();

      expect(changes).toHaveLength(1);
    });
  });

  it('does not leave transactions in localStorage', async () => {
    await nextTick();

    expect(JSON.stringify(localStorage)).not.toContain('A1B2C3');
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

  describe('secured assets', () => {
    let network: ReturnType<typeof replayNetwork>;

    beforeEach(() => {
      network = replayNetwork({ capture: securedAssetsCapture });
      walletStore.$patch({ thorAddress: securedAssetsCapture.address });
    });
    afterEach(() => {
      network.restore();
    });

    it('are loaded with the THORChain balance, also from chains which the wallet does not support', async () => {
      await walletStore.fetchChainBalance('THOR');

      expect(walletStore.errorFetchingBalance).toBeNull();
      const securedAssets = walletStore.getSecuredAssetsFromBalance;
      expect(securedAssets.every(asset => asset.type === AssetType.SECURED)).toBe(true);
      expect(securedAssets.map(asset => assetToString(asset))).toEqual(expect.arrayContaining(['BTC-BTC', 'LTC-LTC', 'SOL-SOL', 'TRON-TRX']));
      expect(walletStore.getTradeAssetsFromBalance).toEqual([]);
      // RUNE stays on top of the list
      expect(walletStore.getParsedThorBalance[0].assetString).toBe('THOR.RUNE');
    });

    it('belong to the THORChain address, not to the address of their L1 chain', () => {
      walletStore.$patch({ btcAddress: 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu' });

      expect(walletStore.getAddressForAsset(assetFromStringEx('BTC-BTC'))).toBe(securedAssetsCapture.address);
      expect(walletStore.getAddressForAsset(assetFromStringEx('BTC~BTC'))).toBe(securedAssetsCapture.address);
      expect(walletStore.getAddressForAsset(assetFromStringEx('BTC.BTC'))).toBe('bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu');
    });
  });
});
