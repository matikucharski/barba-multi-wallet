#!/usr/bin/env node
/**
 * Records THORChain responses used by the tests of the network status (tests/fixtures/thorchain-status.capture.json).
 * It only reads public endpoints, so neither the app nor a browser is needed.
 * Tests expect paused chains: BTC and GAIA were paused at the time of the recording.
 *
 * Usage: npm run test:record:status
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { THORCHAIN_RPC_URL, THORNODE_URL } from '../../api/thorchainEndpoints.ts';

const OUT = process.env.OUT ?? fileURLToPath(new URL('../fixtures/thorchain-status.capture.json', import.meta.url));
// the height and the time of the response are sent only in headers
const RECORDED_HEADERS = ['grpc-metadata-x-cosmos-block-height', 'x-server-time'];

const urls = [`${THORNODE_URL}/thorchain/mimir`, `${THORNODE_URL}/thorchain/inbound_addresses`, `${THORCHAIN_RPC_URL}/status`];
const entries = await Promise.all(urls.map(async (url) => {
  const startedAt = new Date();
  const response = await fetch(url);
  const ttfbMs = Date.now() - startedAt.getTime();
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${response.status} ${url}: ${text}`);
  }
  return {
    phase: 'status',
    method: 'GET',
    url,
    status: response.status,
    startedAt: startedAt.toISOString(),
    ttfbMs,
    durationMs: Date.now() - startedAt.getTime(),
    headers: Object.fromEntries(RECORDED_HEADERS.filter(name => response.headers.has(name)).map(name => [name, response.headers.get(name)])),
    body: JSON.parse(text)
  };
}));

writeFileSync(OUT, `${JSON.stringify({
  description: 'THORChain responses about paused actions recorded with tests/tools/record-thorchain-status.mjs',
  capturedAt: new Date().toISOString(),
  address: '',
  entries
}, null, 1)}\n`);
// eslint-disable-next-line no-console
console.log(`${entries.length} responses saved to ${OUT}`);
