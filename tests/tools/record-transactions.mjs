#!/usr/bin/env node
/**
 * Records THORChain transactions used by the tests of the transaction list (tests/fixtures/transactions.capture.json).
 * It only reads a public endpoint, so neither the app nor a browser is needed.
 *
 * Usage: npm run test:record:transactions -- [thor address with at least two pages of transactions]
 * The default address belongs to a trading bot and not to a person.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MIDGARD_URL } from '../../api/thorchainEndpoints.ts';

const OUT = process.env.OUT ?? fileURLToPath(new URL('../fixtures/transactions.capture.json', import.meta.url));
const address = process.argv[2] ?? 'thor166n4w5039meulfa3p6ydg60ve6ueac7tlt0jws';
// the same as in util/transactions.ts
const PAGE_SIZE = 10;
const FIRST_PAGE_TOKEN = '9223372036854775807';

async function record(phase, query) {
  const url = `${MIDGARD_URL}/v2/actions?${new URLSearchParams({ address, ...query })}`;
  const startedAt = new Date();
  const response = await fetch(url);
  const ttfbMs = Date.now() - startedAt.getTime();
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${response.status} ${url}: ${text}`);
  }
  return {
    phase,
    method: 'GET',
    url,
    status: response.status,
    startedAt: startedAt.toISOString(),
    ttfbMs,
    durationMs: Date.now() - startedAt.getTime(),
    body: JSON.parse(text)
  };
}

const firstPage = await record('first-page', { limit: PAGE_SIZE, nextPageToken: FIRST_PAGE_TOKEN });
const entries = [firstPage, ...await Promise.all([
  record('second-page', { limit: PAGE_SIZE, nextPageToken: firstPage.body.meta.nextPageToken }),
  record('total', { limit: PAGE_SIZE }),
  record('transfers', { type: 'send', limit: PAGE_SIZE, nextPageToken: FIRST_PAGE_TOKEN }),
  record('transfers-total', { type: 'send', limit: PAGE_SIZE })
])];

writeFileSync(OUT, `${JSON.stringify({
  description: 'THORChain transactions recorded with tests/tools/record-transactions.mjs',
  capturedAt: new Date().toISOString(),
  address,
  entries
}, null, 1)}\n`);
// eslint-disable-next-line no-console
console.log(`${entries.length} responses saved to ${OUT}`);
