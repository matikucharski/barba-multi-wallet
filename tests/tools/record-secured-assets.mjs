#!/usr/bin/env node
/**
 * Records THORChain responses used by the tests of secured assets (tests/fixtures/secured-assets.capture.json).
 * It only reads public endpoints, so neither the app nor a browser is needed.
 *
 * Usage: npm run test:record:secured -- [thor address with secured asset balances]
 * The default address belongs to a public contract and not to a person.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { THORNODE_URL, THORCHAIN_RPC_URL } from '../../api/thorchainEndpoints.ts';

const OUT = process.env.OUT ?? fileURLToPath(new URL('../fixtures/secured-assets.capture.json', import.meta.url));
const address = process.argv[2] ?? 'thor1prh3ue5nd4he254eyg3vq4lxvzed65afp9prv9qvdl2cwfq6xcnqah3aet';
const swap = { from: 'LTC-LTC', to: 'ETH-ETH', amount: '1' };

const quoteParams = new URLSearchParams({
  from_asset: swap.from,
  to_asset: swap.to,
  amount: String(Number(swap.amount) * 1e8),
  destination: address,
  liquidity_tolerance_bps: '300' // the default price limit of the swap form
});
// protobuf of QueryAllBalancesRequest: field 1 (address) as a length prefixed string
const balancesRequest = Buffer.concat([Buffer.from([0x0A, address.length]), Buffer.from(address)]).toString('hex');

const requests = [
  { phase: 'balances', url: `${THORNODE_URL}/thorchain/trade/account/${address}` },
  { phase: 'balances', url: THORCHAIN_RPC_URL, postData: { jsonrpc: '2.0', id: 1, method: 'status', params: {} } },
  {
    phase: 'balances',
    url: THORCHAIN_RPC_URL,
    postData: { jsonrpc: '2.0', id: 2, method: 'abci_query', params: { path: '/cosmos.bank.v1beta1.Query/AllBalances', data: balancesRequest, prove: false } }
  },
  { phase: 'swap', url: `${THORNODE_URL}/thorchain/quote/swap?${quoteParams}` },
  { phase: 'convert', url: `${THORNODE_URL}/thorchain/pools` },
  { phase: 'convert', url: `${THORNODE_URL}/thorchain/inbound_addresses` },
  { phase: 'convert', url: `${THORNODE_URL}/thorchain/mimir` },
  { phase: 'convert', url: `${THORNODE_URL}/thorchain/lastblock` }
];

const entries = [];
for (const { phase, url, postData } of requests) {
  const startedAt = new Date();
  const response = await fetch(url, postData && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(postData) });
  const ttfbMs = Date.now() - startedAt.getTime();
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${response.status} ${url}: ${text}`);
  }
  entries.push({
    phase,
    method: postData ? 'POST' : 'GET',
    url,
    ...(postData && { postData }),
    status: response.status,
    startedAt: startedAt.toISOString(),
    ttfbMs,
    durationMs: Date.now() - startedAt.getTime(),
    body: JSON.parse(text)
  });
}

writeFileSync(OUT, `${JSON.stringify({
  description: 'THORChain responses for secured assets recorded with tests/tools/record-secured-assets.mjs',
  capturedAt: new Date().toISOString(),
  address,
  swap,
  entries
}, null, 1)}\n`);
// eslint-disable-next-line no-console
console.log(`${entries.length} responses saved to ${OUT}`);
