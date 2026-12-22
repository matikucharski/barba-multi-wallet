#!/usr/bin/env node
/**
 * Records THORChain responses used by the tests of memoless swaps (tests/fixtures/memoless-swap.capture.json).
 * It only reads public endpoints, nothing is registered on THORChain. Responses about a registered reference
 * are created in the tests, because recording them would need a real registration.
 *
 * Usage: npm run test:record:memoless
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { THORNODE_URL } from '../../api/thorchainEndpoints.ts';

const OUT = process.env.OUT ?? fileURLToPath(new URL('../fixtures/memoless-swap.capture.json', import.meta.url));
// addresses derived from the public BIP39 test vector
const THOR = 'thor1gm00vwsfcp48enm4uv9e5dhm37jtd0ye27wrx0';
const EVM = '0x9858EfFD232B4033E47d90003D41EC34EcaEda94';
const BTC = 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu';
const swap = { from: 'AVAX.AVAX', to: 'ETH.ETH', amount: '10' };

function quote(from, to, amount, destination, refund) {
  const params = new URLSearchParams({ from_asset: from, to_asset: to, amount, destination, liquidity_tolerance_bps: '300' });
  if (refund) {
    params.set('refund_address', refund);
  }
  return `quote/swap?${params}`;
}

const paths = [
  'mimir',
  'inbound_addresses',
  'network',
  'lastblock',
  quote(swap.from, swap.to, '1000000000', EVM, EVM),
  // refused: both addresses do not fit in the memo of a Bitcoin transaction
  quote('BTC.BTC', 'ETH.ETH', '1000000', EVM, BTC),
  quote('BTC.BTC', 'ETH.ETH', '1000000', EVM),
  // other refused quotes
  quote('BTC.BTC', 'ETH.ETH', '1000000', EVM, EVM),
  quote(swap.from, swap.to, '1000000000', BTC, EVM),
  quote(swap.from, swap.to, '1000000000', '0x123', EVM),
  quote(swap.from, swap.to, '100000', EVM, EVM)
];

const entries = await Promise.all(paths.map(async (path) => {
  const url = `${THORNODE_URL}/thorchain/${path}`;
  const startedAt = new Date();
  const response = await fetch(url);
  const ttfbMs = Date.now() - startedAt.getTime();
  const text = await response.text();
  if (!response.ok && response.status !== 400) {
    throw new Error(`${response.status} ${url}: ${text}`);
  }
  return {
    phase: path.split('?')[0],
    method: 'GET',
    url,
    status: response.status,
    startedAt: startedAt.toISOString(),
    ttfbMs,
    durationMs: Date.now() - startedAt.getTime(),
    body: JSON.parse(text)
  };
}));

writeFileSync(OUT, `${JSON.stringify({
  description: 'THORChain responses for memoless swaps recorded with tests/tools/record-memoless-swap.mjs',
  capturedAt: new Date().toISOString(),
  address: THOR,
  swap,
  entries
}, null, 1)}\n`);
// eslint-disable-next-line no-console
console.log(entries.map(({ status, url, body }) => `${status} ${url.split('/thorchain/')[1].slice(0, 90)} ${body.memo ?? body.message ?? ''}`).join('\n'));
