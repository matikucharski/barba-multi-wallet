#!/usr/bin/env node
/**
 * Records THORChain transactions used by the tests of the transaction list (tests/fixtures/transactions.capture.json).
 * It only reads public endpoints, so neither the app nor a browser is needed.
 *
 * Usage: npm run test:record:transactions -- [thor address with at least two pages of transactions]
 * The default address belongs to a trading bot and not to a person.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MIDGARD_URL, THORNODE_URL } from '../../api/thorchainEndpoints.ts';

const OUT = process.env.OUT ?? fileURLToPath(new URL('../fixtures/transactions.capture.json', import.meta.url));
const address = process.argv[2] ?? 'thor166n4w5039meulfa3p6ydg60ve6ueac7tlt0jws';
// the same as in util/transactions.ts
const PAGE_SIZE = 10;
const MAX_LIMIT = 50;
const FIRST_PAGE_TOKEN = '9223372036854775807';

const recordActions = (phase, query, fields) => record(phase, `${MIDGARD_URL}/v2/actions?${new URLSearchParams({ address, ...query })}`, fields);

/** Only the given fields of the response (or of its items) are saved, when there are any. */
async function record(phase, url, fields) {
  const startedAt = new Date();
  const response = await fetch(url);
  const ttfbMs = Date.now() - startedAt.getTime();
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${response.status} ${url}: ${text}`);
  }
  const body = JSON.parse(text);
  const trim = item => fields ? Object.fromEntries(fields.map(field => [field, item[field]])) : item;
  return {
    phase,
    method: 'GET',
    url,
    status: response.status,
    startedAt: startedAt.toISOString(),
    ttfbMs,
    durationMs: Date.now() - startedAt.getTime(),
    body: Array.isArray(body) ? body.map(trim) : trim(body)
  };
}

const firstPage = await recordActions('first-page', { limit: PAGE_SIZE, nextPageToken: FIRST_PAGE_TOKEN });
// the next page starts with the block in which the first one ends, so it repeats transactions of this block
const { height: lastHeight } = firstPage.body.actions.at(-1);
const repeatedCount = firstPage.body.actions.filter(({ height }) => height === lastHeight).length;
const entries = [firstPage, ...await Promise.all([
  recordActions('second-page', { limit: PAGE_SIZE + repeatedCount, nextPageToken: `${BigInt(lastHeight) + 1n}0000000000` }),
  recordActions('total', { limit: MAX_LIMIT }, ['count']),
  recordActions('transfers', { type: 'send', limit: PAGE_SIZE, nextPageToken: FIRST_PAGE_TOKEN }),
  recordActions('transfers-total', { type: 'send', limit: MAX_LIMIT }, ['count'])
])];

// USD prices in the blocks of all recorded transactions, the same requests as in util/usdPrices.ts
const RUNE = 'THOR.RUNE';
const priceUrls = new Set(entries.flatMap(({ body }) => body.actions ?? []).flatMap(({ in: inputs, out: outputs, height }) => {
  const assets = [RUNE, ...[...inputs, ...outputs].flatMap(({ coins }) => coins).map(({ asset }) => asset.replace(/^(\w+)[~/-]/, '$1.'))];
  return assets.map(asset => `${THORNODE_URL}/thorchain/${asset === RUNE ? 'network' : `pool/${asset}`}?height=${height}`);
}));
const prices = await Promise.all([...priceUrls].map(url => record('prices', url, [url.includes('/network') ? 'rune_price_in_tor' : 'asset_tor_price'])));
// THORNode does not keep old blocks, so prices from this hour come from Midgard. Its prices of BSC.USDT are wrong.
const OLD_HOUR = Date.UTC(2026, 8, 23, 12) / 1000;
const hourQuery = new URLSearchParams({ interval: 'hour', from: OLD_HOUR, to: OLD_HOUR + 3600 });
const oldPrices = await Promise.all([
  record('old-prices', `${MIDGARD_URL}/v2/history/rune?${hourQuery}`),
  record('old-prices', `${MIDGARD_URL}/v2/history/depths/BTC.BTC?${hourQuery}`),
  record('old-prices', `${MIDGARD_URL}/v2/pools`, ['asset', 'assetPriceUSD']),
  record('old-prices', `${THORNODE_URL}/thorchain/pools`, ['asset', 'asset_tor_price'])
]);
entries.push(...prices, ...oldPrices);

writeFileSync(OUT, `${JSON.stringify({
  description: 'THORChain transactions recorded with tests/tools/record-transactions.mjs',
  capturedAt: new Date().toISOString(),
  address,
  entries
}, null, 1)}\n`);
// eslint-disable-next-line no-console
console.log(`${entries.length} responses saved to ${OUT}`);
