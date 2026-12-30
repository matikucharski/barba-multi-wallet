import { http, HttpResponse, passthrough } from 'msw';
import { setupServer } from 'msw/node';
import { vi } from 'vitest';
import recordedMemolessCapture from '../fixtures/memoless-swap.capture.json';
import recordedSecuredAssetsCapture from '../fixtures/secured-assets.capture.json';
import recordedCapture from '../fixtures/swap-trade-assets.capture.json';
import recordedStatusCapture from '../fixtures/thorchain-status.capture.json';
import recordedTransactionsCapture from '../fixtures/transactions.capture.json';

/**
 * Replays network traffic recorded with the scripts from tests/tools,
 * so stores and components can be tested against real THORChain responses without network access.
 * Requests are intercepted on the http level (MSW), which covers axios used by xchainjs libs and fetch used
 * by the cosmos rpc client. Nuxt's $fetch is replaced as well, because the test runtime routes it on its own.
 * A request which was not recorded gets a 404 and fails the test in restore() instead of reaching the network.
 */
export interface CaptureEntry {
  phase: string
  method: string
  url: string
  postData?: any
  status: number
  ttfbMs: number
  durationMs: number
  /** Recorded only when the app reads them */
  headers?: Record<string, string>
  body: any
}
export interface Capture {
  capturedAt?: string
  address: string
  swap?: { from: string, to: string, amount: string }
  entries: CaptureEntry[]
}
export interface ReplayedCall {
  method: string
  url: string
  postData?: any
}
interface Override {
  urlPart: string
  status: number
  body: any
  headers?: Record<string, string>
}
interface ReplayedResponse {
  status: number
  body: any
  headers?: Record<string, string>
}
export interface ReplayOptions {
  /**
   * Multiplier of the recorded response time: 0 (default) responds immediately, 1 responds as slow as the real api did.
   */
  latency?: number
  /** Recording to replay, the swap of trade assets by default. */
  capture?: Capture
}

export const capture = recordedCapture as Capture;
export const securedAssetsCapture = recordedSecuredAssetsCapture as Capture;
export const memolessCapture = recordedMemolessCapture as Capture;
export const transactionsCapture = recordedTransactionsCapture as Capture;
export const statusCapture = recordedStatusCapture as Capture;

export function findEntry(urlPart: string, { entries }: Capture = capture): CaptureEntry {
  const entry = entries.find(e => e.url.includes(urlPart));
  if (!entry) { throw new Error(`No recorded entry for ${urlPart}`); }
  return entry;
}

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*'
};

function normalizeUrl(url: string) {
  const parsed = new URL(url);
  parsed.searchParams.sort();
  return parsed.toString();
}

function parseBody(body: unknown) {
  if (typeof body !== 'string' || body === '') { return body || undefined; }
  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
}

export function replayNetwork(options: ReplayOptions = {}) {
  const { entries } = options.capture ?? capture;
  const calls: ReplayedCall[] = [];
  const unmatched: ReplayedCall[] = [];
  const overrides: Override[] = [];

  async function respond(method: string, url: string, postData?: any): Promise<ReplayedResponse> {
    const call = { method: method.toUpperCase(), url, postData };
    const entry = entries.find((e) => {
      if (e.method !== call.method || normalizeUrl(e.url) !== normalizeUrl(url)) { return false; }
      // json-rpc calls share one url, they differ by the rpc method and its params
      return !e.postData || (e.postData.method === postData?.method && JSON.stringify(e.postData.params) === JSON.stringify(postData?.params));
    });
    if (!entry) {
      unmatched.push(call);
      // 4xx is not retried by axios-retry which xchainjs libs use
      return { status: 404, body: { error: `No recorded response for ${call.method} ${url}` } };
    }
    calls.push(call);
    if (options.latency) {
      await new Promise(resolve => setTimeout(resolve, entry.durationMs * options.latency));
    }
    const override = overrides.find(o => url.includes(o.urlPart));
    if (override) {
      return { status: override.status, body: override.body, headers: override.headers ?? entry.headers };
    }
    // json-rpc response has to carry the id of the request
    const body = entry.postData && postData?.id !== undefined ? { ...entry.body, id: postData.id } : entry.body;
    return { status: entry.status, body: structuredClone(body), headers: entry.headers };
  }

  const server = setupServer(http.all('*', async ({ request }) => {
    if (['localhost', '127.0.0.1'].includes(new URL(request.url).hostname)) {
      return passthrough(); // Nuxt test runtime internals
    }
    if (request.method === 'OPTIONS') {
      return new HttpResponse(null, { status: 204, headers: corsHeaders }); // CORS preflight made by the DOM environment
    }
    const { status, body, headers } = await respond(request.method, request.url, parseBody(await request.text()));
    return HttpResponse.json(body, { status, headers: { ...corsHeaders, ...headers } });
  }));
  // the handler above answers every request, so nothing is left unhandled
  server.listen();

  async function fetchRaw(url: string, fetchOptions: { method?: string, query?: Record<string, string>, body?: unknown } = {}) {
    const fullUrl = new URL(url);
    Object.entries(fetchOptions.query ?? {}).forEach(([key, value]) => fullUrl.searchParams.set(key, value));
    const { status, body, headers } = await respond(fetchOptions.method ?? 'GET', fullUrl.toString(), parseBody(fetchOptions.body));
    if (status >= 400) {
      // FetchError has the parsed response in `data`
      throw Object.assign(new Error(`[${fetchOptions.method ?? 'GET'}] "${fullUrl}": ${status}`), { data: body, status });
    }
    return { _data: body, headers: new Headers(headers) };
  }
  vi.stubGlobal('$fetch', Object.assign(async (...params: Parameters<typeof fetchRaw>) => (await fetchRaw(...params))._data, { raw: fetchRaw }));

  return {
    /** Recorded requests made by the code under test, in order. */
    calls,
    /** Requests made by the code under test which are missing in the recording. */
    unmatched,
    callsTo(urlPart: string) {
      return calls.filter(call => call.url.includes(urlPart));
    },
    /** Responds to recorded requests matching the url part with a modified response. */
    override(urlPart: string, body: any, status = 200, headers?: Record<string, string>) {
      overrides.unshift({ urlPart, body, status, headers });
    },
    /** Stops the replay. Throws when the code under test made a request which is not in the recording. */
    restore() {
      server.close();
      vi.unstubAllGlobals();
      if (unmatched.length > 0) {
        throw new Error(`Requests missing in the recording:\n${unmatched.map(call => `${call.method} ${call.url} ${call.postData ? JSON.stringify(call.postData) : ''}`).join('\n')}`);
      }
    }
  };
}
