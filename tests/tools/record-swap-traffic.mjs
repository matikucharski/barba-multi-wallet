/* eslint-disable no-console */
// Records the network traffic (requests, responses and timing) of the swap flow for trade assets
// by driving the locally running app in Brave through the DevTools protocol.
// The result is written as a fixture which tests/helpers/replayNetwork.ts replays in unit tests.
//
// Usage (the dev server has to be running on http://localhost:7777):
//   node tests/tools/record-swap-traffic.mjs <thor address with trade asset balances> [FROM,TO,AMOUNT]
//   node tests/tools/record-swap-traffic.mjs thor1... BTC.BTC,LTC.LTC,0.01
//
// The wallet is opened watch-only for the given public address and the flow stops at the swap estimate:
// nothing is signed or broadcast and no keystore is needed.
//
// Environment:
//   BROWSER_BIN  browser binary to start (default: brave-browser), it runs headless with a temporary profile
//   CDP_PORT     attach to an already running browser started with --remote-debugging-port instead of starting one
//   APP_URL      app url (default: http://localhost:7777)
//   OUT          output file (default: tests/fixtures/swap-trade-assets.capture.json)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [ADDRESS, SWAP = 'BTC.BTC,LTC.LTC,0.01'] = process.argv.slice(2);
if (!ADDRESS) {
  console.error('Usage: node tests/tools/record-swap-traffic.mjs <thor address> [FROM,TO,AMOUNT]');
  process.exit(1);
}
const [FROM, TO, AMOUNT] = SWAP.split(',');
const APP = process.env.APP_URL || 'http://localhost:7777';
const OUT = process.env.OUT || 'tests/fixtures/swap-trade-assets.capture.json';
// number of swap history entries kept in the fixture (the app shows 6)
const KEPT_ACTIONS = 8;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// *** BROWSER ***
let browserProcess = null;
let profileDir = null;
let port = process.env.CDP_PORT;
if (!port) {
  port = 9333;
  profileDir = mkdtempSync(join(tmpdir(), 'barba-wallet-record-'));
  browserProcess = spawn(process.env.BROWSER_BIN || 'brave-browser', [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profileDir}`,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank'
  ], { stdio: 'ignore' });
}
async function getBrowserVersion() {
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      return await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    } catch {
      await sleep(250);
    }
  }
  throw new Error(`Browser DevTools endpoint is not reachable on port ${port}`);
}
const version = await getBrowserVersion();

// *** DEVTOOLS PROTOCOL ***
const ws = new WebSocket(version.webSocketDebuggerUrl);
await new Promise(resolve => ws.addEventListener('open', resolve));
// pending protocol calls do not keep the event loop alive on their own
const keepAlive = setInterval(() => {}, 1000);
let lastId = 0;
const pending = new Map();
const listeners = [];
ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) {
      reject(new Error(JSON.stringify(message.error)));
    } else {
      resolve(message.result);
    }
  } else if (message.method) {
    listeners.forEach(listener => listener(message));
  }
});
function send(method, params = {}, sessionId) {
  return new Promise((resolve, reject) => {
    const id = ++lastId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const page = (method, params) => send(method, params, sessionId);
await page('Page.enable');
await page('Runtime.enable');
await page('Network.enable', { maxTotalBufferSize: 200_000_000, maxResourceBufferSize: 50_000_000 });
await page('Network.setCacheDisabled', { cacheDisabled: true });
await page('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });

// *** NETWORK RECORDING ***
const requests = new Map();
const bodyJobs = [];
let phase = 'load';
listeners.push((message) => {
  if (message.sessionId !== sessionId) { return; }
  const params = message.params;
  if (message.method === 'Network.requestWillBeSent') {
    requests.set(params.requestId, {
      phase,
      method: params.request.method,
      url: params.request.url,
      postData: params.request.postData,
      resourceType: params.type,
      startedAt: new Date(params.wallTime * 1000).toISOString(),
      start: params.timestamp
    });
  } else if (message.method === 'Network.responseReceived') {
    const request = requests.get(params.requestId);
    if (request) {
      request.status = params.response.status;
      request.mimeType = params.response.mimeType;
      request.ttfbMs = Math.round((params.timestamp - request.start) * 1000);
    }
  } else if (message.method === 'Network.loadingFinished') {
    const request = requests.get(params.requestId);
    if (request) {
      request.durationMs = Math.round((params.timestamp - request.start) * 1000);
      request.encodedBytes = params.encodedDataLength;
      if (isApiCall(request)) {
        bodyJobs.push(page('Network.getResponseBody', { requestId: params.requestId }).then((response) => {
          request.body = response.base64Encoded ? Buffer.from(response.body, 'base64').toString() : response.body;
        }).catch(() => {}));
      }
    }
  } else if (message.method === 'Network.loadingFailed') {
    const request = requests.get(params.requestId);
    if (request) {
      request.failed = params.errorText;
    }
  }
});
// app's own modules, images and CORS preflights are not interesting
function isApiCall(request) {
  return !request.url.startsWith(APP) && !request.url.startsWith('data:') && request.method !== 'OPTIONS' && ['Fetch', 'XHR'].includes(request.resourceType);
}

// *** PAGE HELPERS ***
async function evaluate(expression, timeout = 60000) {
  const response = await Promise.race([
    page('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }),
    sleep(timeout).then(() => { throw new Error('evaluate timeout'); })
  ]);
  if (response.exceptionDetails) {
    throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
  }
  return response.result.value;
}
async function waitFor(expression, timeout, label) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await evaluate(expression, 5000).catch(() => false)) { return; }
    await sleep(250);
  }
  throw new Error(`Timeout waiting for ${label}`);
}
async function click(expression) {
  const position = await evaluate(`(() => {
    const element = ${expression};
    if (!element) { return null; }
    element.scrollIntoView({ block: 'center' });
    const rect = element.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  })()`);
  if (!position) { throw new Error(`Element not found: ${expression}`); }
  await page('Input.dispatchMouseEvent', { type: 'mouseMoved', ...position });
  await page('Input.dispatchMouseEvent', { type: 'mousePressed', ...position, button: 'left', clickCount: 1 });
  await page('Input.dispatchMouseEvent', { type: 'mouseReleased', ...position, button: 'left', clickCount: 1 });
}
async function press(key, code, keyCode, modifiers = 0) {
  await page('Input.dispatchKeyEvent', { type: 'keyDown', key, code, modifiers, windowsVirtualKeyCode: keyCode });
  await page('Input.dispatchKeyEvent', { type: 'keyUp', key, code, modifiers, windowsVirtualKeyCode: keyCode });
}
const globalProperties = `document.querySelector('#__nuxt').__vue_app__.config.globalProperties`;
const walletStore = `${globalProperties}.$pinia._s.get('wallet')`;
const button = pattern => `[...document.querySelectorAll('button, a')].find(element => ${pattern}.test(element.textContent.trim()))`;
const selects = `document.querySelectorAll('main button[aria-haspopup=listbox], [id*=swap] button[aria-haspopup=listbox]')`;
const tradeOption = label => `[...document.querySelectorAll('[role=option]')].find(option => option.textContent.includes('${label}') && option.textContent.includes('trade'))`;
const isIdle = `![...document.querySelectorAll('button')].some(element => element.querySelector('.animate-spin'))`;

// *** FLOW ***
let flowError = null;
try {
  await page('Page.navigate', { url: APP });
  await waitFor(`!!document.querySelector('#__nuxt')?.__vue_app__ && !!${walletStore}`, 120000, 'app boot');
  await sleep(1500);

  phase = 'balances';
  await evaluate(`(async () => {
    const wallet = ${walletStore};
    wallet.$patch({ thorAddress: '${ADDRESS}', isSignedIn: true, chainsToShow: ['THOR'] });
    await wallet.fetchChainBalance('THOR');
  })()`);

  phase = 'open-swap';
  await evaluate(`${globalProperties}.$router.push('/swap').then(() => true)`);
  const estimateButton = button('/^(Estimate swap|Podgląd wymiany)/');
  await waitFor(`!!${estimateButton}`, 60000, 'swap form');
  await sleep(2500);

  phase = 'select-assets';
  // selects of the swap form: chain, input asset, output asset
  await click(`${selects}[1]`);
  await waitFor(`!!${tradeOption(FROM)}`, 10000, `input asset ${FROM}`);
  await click(tradeOption(FROM));
  await sleep(800);
  await click(`${selects}[2]`);
  await waitFor(`!!${tradeOption(TO)}`, 10000, `output asset ${TO}`);
  await click(tradeOption(TO));
  await sleep(2500);

  phase = 'enter-amount';
  await click(`document.querySelector('input[type=text]')`);
  await press('a', 'KeyA', 65, 2); // ctrl+a
  await page('Input.insertText', { text: AMOUNT });
  await press('Tab', 'Tab', 9);
  await sleep(4000);

  phase = 'estimate';
  await click(estimateButton);
  await sleep(1000);
  await waitFor(isIdle, 60000, 'estimate');
  await sleep(3000);

  phase = 'transactions';
  await click(button('/^(Transakcje|Transactions)/'));
  const fetchTransactionsButton = button('/^Fetch transactions/');
  await waitFor(`!!${fetchTransactionsButton}`, 10000, 'transactions sidebar');
  await sleep(500);
  await click(fetchTransactionsButton);
  await sleep(1000);
  await waitFor(isIdle, 90000, 'transactions');
  await sleep(1500);
} catch (error) {
  flowError = error;
}

await Promise.all(bodyJobs);
await send('Target.closeTarget', { targetId }).catch(() => {});
ws.close();
clearInterval(keepAlive);
if (browserProcess) {
  browserProcess.kill();
  await sleep(500);
  rmSync(profileDir, { recursive: true, force: true });
}
if (flowError) {
  console.error(`Recording failed in phase "${phase}": ${flowError.message}`);
  process.exit(1);
}

// *** FIXTURE ***
const seen = new Set();
const entries = [...requests.values()].filter(isApiCall).filter(request => request.body !== undefined).map((request) => {
  let body = request.body;
  try {
    body = JSON.parse(request.body);
  } catch {
    // not a json response, keep it as text
  }
  return {
    phase: request.phase,
    method: request.method,
    url: request.url,
    ...(request.postData ? { postData: JSON.parse(request.postData) } : {}),
    status: request.status,
    startedAt: request.startedAt,
    ttfbMs: request.ttfbMs,
    durationMs: request.durationMs,
    encodedBytes: request.encodedBytes,
    body
  };
}).filter((entry) => {
  // the same call repeated later in the flow adds nothing to the fixture (json-rpc ids are random)
  const key = `${entry.method} ${entry.url} ${JSON.stringify({ ...entry.postData, id: 0 })}`;
  if (seen.has(key)) { return false; }
  seen.add(key);
  return true;
});

// Trims big responses to what the recorded flow uses, to keep the fixture small.
const actions = entries.find(entry => entry.url.includes('/v2/actions'));
if (actions) {
  actions.body.actions = actions.body.actions.slice(0, KEPT_ACTIONS);
}
const pools = entries.find(entry => entry.url.endsWith('/thorchain/pools'));
if (pools) {
  const withoutPools = JSON.stringify(entries.filter(entry => entry !== pools)).replaceAll('~', '.').replaceAll('/', '.');
  pools.body = pools.body.filter(pool => withoutPools.includes(`"${pool.asset}"`) || withoutPools.includes(`=${encodeURIComponent(pool.asset)}&`));
}

writeFileSync(OUT, `${JSON.stringify({
  description: 'Network traffic of the swap flow for trade assets recorded with tests/tools/record-swap-traffic.mjs',
  capturedAt: new Date().toISOString(),
  browser: version.Browser,
  address: ADDRESS,
  swap: { from: FROM, to: TO, amount: AMOUNT },
  entries
}, null, 1)}\n`);

console.log(`Recorded ${entries.length} api calls to ${OUT}`);
for (const entry of entries) {
  console.log(`${entry.phase.padEnd(14)} ${entry.method.padEnd(5)} ${String(entry.status).padEnd(4)} ${String(entry.durationMs).padStart(6)} ms  ${entry.url.slice(0, 110)}${entry.postData?.method ? ` [${entry.postData.method} ${entry.postData.params?.path ?? ''}]` : ''}`);
}
process.exit(0);
