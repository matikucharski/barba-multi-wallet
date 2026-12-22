import { assetFromString, assetToString } from '@xchainjs/xchain-util';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findEntry, replayNetwork, transactionsCapture as capture } from '../helpers/replayNetwork';
import { parseAssetName } from '~/util/transactions';

describe('USD prices of transactions', () => {
  let network: ReturnType<typeof replayNetwork>;
  let fetchUsdPrice: typeof import('~/util/usdPrices').fetchUsdPrice;

  const BSC_USDT = 'BSC.USDT-0X55D398326F99059FF775485246999027B3197955';
  const now = new Date(capture.capturedAt).getTime();
  // the hour of old prices in the recording
  const old = { height: '27900000', date: Date.UTC(2026, 8, 23, 12, 34) };
  const poolEntry = capture.entries.find(({ url }) => /\/pool\/ETH\.USDC.*height/.test(url));
  const [, poolName, height] = poolEntry.url.match(/\/pool\/(.+)\?height=(\d+)/);
  const recent = { height, date: now - 60_000 };

  beforeEach(async () => {
    vi.useFakeTimers({ now, toFake: ['Date'] });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    network = replayNetwork({ capture });
    vi.resetModules(); // prices are remembered in the module
    ({ fetchUsdPrice } = await import('~/util/usdPrices'));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    network.restore();
  });

  it('come from the block of the transaction, the same for all kinds of an asset', async () => {
    const price = Number(poolEntry.body.asset_tor_price) / 1e8;

    for (const separator of ['.', '~', '-']) {
      const asset = assetFromString(poolName.replace('.', separator));
      expect(await fetchUsdPrice(asset, recent), assetToString(asset)).toBeCloseTo(price);
    }
    expect(network.calls).toHaveLength(1); // the price is remembered
  });

  it('come from Midgard when THORNode does not have the block any more', async () => {
    const { intervals } = findEntry('/history/depths/BTC.BTC', capture).body;
    const { intervals: runeIntervals } = findEntry('/history/rune', capture).body;

    expect(await fetchUsdPrice(assetFromString('BTC~BTC'), old)).toBeCloseTo(Number(intervals[0].assetPriceUSD));
    expect(await fetchUsdPrice(assetFromString('THOR.RUNE'), old)).toBeCloseTo(Number(runeIntervals[0].runePriceUSD));
    expect(network.callsTo('height=')).toEqual([]);
  });

  it('are not given when Midgard has a wrong price of the asset', async () => {
    const midgardPool = findEntry('/v2/pools', capture).body.find(({ asset }: any) => asset === BSC_USDT);
    expect(Number(midgardPool.assetPriceUSD)).toBeLessThan(0.9);

    expect(await fetchUsdPrice(assetFromString(BSC_USDT), old)).toBeUndefined();
    expect(network.callsTo('/history/')).toEqual([]);
  });

  it('are fetched again after an error', async () => {
    const asset = assetFromString('BTC.BTC');
    network.override('/history/depths/BTC.BTC', 'error', 400);
    expect(await fetchUsdPrice(asset, old)).toBeUndefined();

    network.override('/history/depths/BTC.BTC', { intervals: [{ assetPriceUSD: '50000' }] });
    expect(await fetchUsdPrice(asset, old)).toBe(50000);
  });

  it('are not known before the pool existed', async () => {
    network.override('/history/depths/BTC.BTC', { intervals: [{ assetPriceUSD: 'NaN' }] });

    expect(await fetchUsdPrice(assetFromString('BTC.BTC'), old)).toBeUndefined();
  });

  it('are not requested for tokens of apps, which have no pool', async () => {
    expect(await fetchUsdPrice(parseAssetName('X/GHOST-VAULT/RUNE'), recent)).toBeUndefined();
    expect(network.calls).toEqual([]);
  });
});
