import { type Capture, capture, findEntry } from './replayNetwork';
import { MIDGARD_URL } from '~/api/thorchainEndpoints';

interface QuoteOptions {
  limitPercent?: number;
  expectedOutput?: number;
  /** /INTERVAL/QUANTITY of a streaming swap */
  limitSuffix?: string;
  /** Recording which the quote is taken from */
  source?: Capture;
}

/** Seconds. The recorded one is already in the past */
const QUOTE_EXPIRY = Math.floor(Date.now() / 1000) + 24 * 60 * 60;
const findQuote = (source: Capture) => findEntry('/thorchain/quote/swap', source);
export const recordedQuote = findQuote(capture).body;

/** The recorded quote with a price limit. THORNode counts it from the expected amount and places it in the memo. */
export function createQuote({ limitPercent = 3, expectedOutput, limitSuffix = '', source = capture }: QuoteOptions = {}) {
  const { body } = findQuote(source);
  const output = expectedOutput ?? Number(body.expected_amount_out);
  const memo = body.memo.split(':').slice(0, 3).join(':');
  const limit = Math.floor(output * (10000 - limitPercent * 100) / 10000);
  return { ...body, expected_amount_out: String(output), expiry: QUOTE_EXPIRY, memo: `${memo}:${limit}${limitSuffix}` };
}

/** The recorded traffic with quotes for settings which can be chosen in the swap form */
export function withPriceLimits(source: Capture): Capture {
  const recorded = findQuote(source);
  const createEntry = (limitPercent: number, streamingInterval?: number) => {
    const url = new URL(recorded.url);
    url.searchParams.set('liquidity_tolerance_bps', String(limitPercent * 100));
    if (streamingInterval) {
      url.searchParams.set('streaming_interval', String(streamingInterval));
    }
    return { ...recorded, url: url.toString(), body: createQuote({ limitPercent, limitSuffix: streamingInterval ? `/${streamingInterval}/0` : '', source }) };
  };
  // the recorded quote has no limit. The same one is made right before sending
  return { ...source, entries: [...source.entries, createEntry(3), createEntry(1), createEntry(3, 3)] };
}

/** THORNode refuses to add the limit to a memo which would have more than 80 bytes. The messages come from mainnet */
export function withLongMemo(source: Capture, { from, to, destination }: { from: string, to: string, destination: string }): Capture {
  const recorded = findQuote(source);
  const url = new URL(recorded.url);
  Object.entries({ from_asset: from, to_asset: to, destination }).forEach(([key, value]) => url.searchParams.set(key, value));
  const quote = { ...recorded, url: url.toString(), body: { ...recorded.body, expiry: QUOTE_EXPIRY, fees: { ...recorded.body.fees, asset: to }, memo: `=:l:${destination}:0/0/5` } };
  url.searchParams.set('liquidity_tolerance_bps', '300');
  const refusal = { ...recorded, url: url.toString(), status: 400, body: { code: 3, message: 'generated memo too long for source chain: invalid request', details: [] as any[] } };
  // decimals of L1 assets are read from Midgard
  const pools = { ...recorded, url: `${MIDGARD_URL}/v2/pools`, body: [from, to].map(asset => ({ asset, nativeDecimal: '8' })) };
  return { ...source, entries: [...source.entries, quote, refusal, pools] };
}

export const swapCapture = withPriceLimits(capture);
