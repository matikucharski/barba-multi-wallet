import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assetFromString } from '@xchainjs/xchain-util';
import { findEntry, replayNetwork, securedAssetsCapture as capture } from '../helpers/replayNetwork';
import { thorchainCache } from '~/api/thorchainMidgard';
import { usePoolsStore } from '~/stores/pools';
import { useWalletStore } from '~/stores/wallet';

describe('USD prices of assets', () => {
  let network: ReturnType<typeof replayNetwork>;
  let poolsStore: ReturnType<typeof usePoolsStore>;

  const recordedPools = findEntry('/thorchain/pools', capture).body as { asset: string, status: string, asset_tor_price: string }[];
  const recordedPrice = (pool: string) => Number(recordedPools.find(({ asset }) => asset === pool).asset_tor_price) / 1e8;
  const getPrice = (asset: string) => poolsStore.getUsdPrice(assetFromString(asset));
  const expireCache = () => {
    // the library keeps pools for a few seconds, which is longer than a test
    (thorchainCache as any).poolCache.cacheTimestamp = undefined;
  };

  beforeEach(() => {
    network = replayNetwork({ capture });
    expireCache();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    poolsStore = usePoolsStore();
    poolsStore.$reset();
    useWalletStore().$reset();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    poolsStore.$reset();
    useWalletStore().$reset();
    network.restore();
  });

  it('are the same for every type of the asset', async () => {
    expect(getPrice('BTC.BTC')).toBeUndefined(); // not known yet

    await poolsStore.fetchPools();

    for (const asset of ['BTC.BTC', 'BTC~BTC', 'BTC-BTC', 'BTC/BTC']) {
      expect(getPrice(asset), asset).toBe(recordedPrice('BTC.BTC'));
    }
    const usdc = 'USDC-0XA0B86991C6218B36C1D19D4A2E9EB0CE3606EB48';
    expect(getPrice(`ETH-${usdc}`)).toBe(recordedPrice(`ETH.${usdc}`));
  });

  it('include RUNE, which has no pool, without another request', async () => {
    // recorded together with rune_price_in_tor from /thorchain/network
    network.override('/thorchain/pools', [
      { asset: 'DOGE.DOGE', status: 'Available', balance_asset: '1076751830174639', balance_rune: '105663752927469', asset_tor_price: '4702154' },
      { asset: 'BTC.BTC', status: 'Available', balance_asset: '20558298367', balance_rune: '2076210808265799', asset_tor_price: '4839168342141' }
    ]);

    await poolsStore.fetchPools();

    expect(getPrice('THOR.RUNE')).toBeCloseTo(0.47916650, 8);
    expect(network.calls).toHaveLength(1);
  });

  it('are not known for inactive pools, because nobody corrects their prices, and for tokens without a pool', async () => {
    const inactivePool = 'AVAX.SOL-0XFE6B19286885A4F7F55ADAD09C3CD1F906D2478F';
    expect(recordedPrice(inactivePool) / recordedPrice('SOL.SOL')).toBeGreaterThan(1.4);

    await poolsStore.fetchPools();

    expect(getPrice(inactivePool)).toBeUndefined();
    expect(getPrice('THOR.UNKNOWN')).toBeUndefined();
  });

  it('are not known when no pool is active or prices are missing', async () => {
    network.override('/thorchain/pools', [{ asset: 'BTC.BTC', status: 'Staged', balance_asset: '1', balance_rune: '1', asset_tor_price: '1' }]);
    await poolsStore.fetchPools();
    expect(poolsStore.usdPrices).toEqual({});

    expireCache();
    network.override('/thorchain/pools', [{ asset: 'BTC.BTC', status: 'Available', balance_asset: '1', balance_rune: '1' }]);
    await poolsStore.fetchPools();
    expect(poolsStore.usdPrices).toEqual({});
  });

  it('stay when they can not be refreshed', async () => {
    await poolsStore.fetchPools();
    expireCache();
    network.override('/thorchain/pools', { error: 'not found' }, 404);

    await poolsStore.fetchPools();

    expect(getPrice('BTC.BTC')).toBe(recordedPrice('BTC.BTC'));
  });

  it('are loaded with one request for balances of all chains', async () => {
    const walletStore = useWalletStore();
    const fetchChainBalance = vi.spyOn(walletStore, 'fetchChainBalance').mockResolvedValue(undefined);
    walletStore.$patch({ chainsToShow: ['THOR', 'BTC', 'DOGE'] });

    await walletStore.fetchAllBalances();
    await vi.waitFor(() => expect(getPrice('BTC.BTC')).toBeGreaterThan(0));

    expect(fetchChainBalance).toHaveBeenCalledTimes(3);
    expect(network.callsTo('/thorchain/pools')).toHaveLength(1);
  });
});
