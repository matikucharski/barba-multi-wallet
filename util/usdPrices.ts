import type { AnyAsset } from '@xchainjs/xchain-util';
import { MIDGARD_URL, THORNODE_URL } from '~/api/thorchainEndpoints';
import { getPoolName } from '~/util';

/**
 * USD prices of assets at the time of a transaction.
 * THORNode knows the exact price in every block, but it keeps only the latest ones (about 41 days).
 * Older prices come from Midgard, one for every hour. It counts balances of pools on its own and for some of them
 * the result is far from the truth (for example 0.51 USD for BSC.USDT), so prices of these pools are not used.
 */
const RUNE_POOL = 'THOR.RUNE';
const HOUR = 3600;
const THORNODE_HISTORY_MS = 40 * 24 * HOUR * 1000;
const MAX_MIDGARD_DIFFERENCE = 0.1;

interface Moment {
  height: string;
  /** Milliseconds */
  date: number;
}

// prices from the past do not change, so each of them is fetched only once
const cache = new Map<string, Promise<unknown>>();
function fetchOnce<T>(key: string, fetchValue: () => Promise<T>): Promise<T> {
  if (!cache.has(key)) {
    const request = fetchValue();
    cache.set(key, request);
    request.catch(() => cache.delete(key));
  }
  return cache.get(key) as Promise<T>;
}

/** TOR is the USD of THORChain. */
async function fetchThornodePrice(pool: string, height: string) {
  const query = { height };
  const price = pool === RUNE_POOL
    ? (await $fetch<{ rune_price_in_tor: string }>(`${THORNODE_URL}/thorchain/network`, { query })).rune_price_in_tor
    : (await $fetch<{ asset_tor_price: string }>(`${THORNODE_URL}/thorchain/pool/${pool}`, { query })).asset_tor_price;
  return Number(price) / 1e8;
}

/** Pools which have now a similar price in Midgard and in THORNode. */
function fetchAccuratePools() {
  return fetchOnce('accurate pools', async () => {
    const [midgardPools, thornodePools] = await Promise.all([
      $fetch<{ asset: string, assetPriceUSD: string }[]>(`${MIDGARD_URL}/v2/pools`),
      $fetch<{ asset: string, asset_tor_price: string }[]>(`${THORNODE_URL}/thorchain/pools`)
    ]);
    const realPrices = new Map(thornodePools.map(pool => [pool.asset, Number(pool.asset_tor_price) / 1e8]));
    return midgardPools
      .filter(({ asset, assetPriceUSD }) => Math.abs(Number(assetPriceUSD) / realPrices.get(asset) - 1) <= MAX_MIDGARD_DIFFERENCE)
      .map(({ asset }) => asset);
  });
}

async function fetchMidgardPrice(pool: string, date: number) {
  const from = Math.floor(date / 1000 / HOUR) * HOUR;
  const query = { interval: 'hour', from, to: from + HOUR };
  if (pool === RUNE_POOL) {
    const { intervals } = await $fetch<{ intervals: { runePriceUSD: string }[] }>(`${MIDGARD_URL}/v2/history/rune`, { query });
    return Number(intervals[0]?.runePriceUSD);
  }
  if (!(await fetchAccuratePools()).includes(pool)) {
    return undefined;
  }
  const { intervals } = await $fetch<{ intervals: { assetPriceUSD: string }[] }>(`${MIDGARD_URL}/v2/history/depths/${pool}`, { query });
  return Number(intervals[0]?.assetPriceUSD);
}

/** Returns undefined when the price is not known, for example for tokens of THORChain apps which have no pool. */
export async function fetchUsdPrice(asset: AnyAsset, { height, date }: Moment): Promise<number | undefined> {
  const pool = getPoolName(asset);
  if (pool.includes('/')) {
    return undefined; // X/GHOST-VAULT/RUNE
  }
  try {
    const price = await fetchOnce(`${pool} ${height}`, async () => {
      if (Date.now() - date > THORNODE_HISTORY_MS) {
        return fetchMidgardPrice(pool, date);
      }
      return fetchThornodePrice(pool, height).catch(() => fetchMidgardPrice(pool, date));
    });
    return price > 0 ? price : undefined; // it can be also NaN
  } catch (error) {
    // eslint-disable-next-line no-console
    console.log(`Error fetching USD price of ${pool} =>`, error);
    return undefined;
  }
}
