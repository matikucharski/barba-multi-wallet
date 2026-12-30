import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assetFromStringEx } from '@xchainjs/xchain-util';
import { findEntry, replayNetwork, statusCapture } from '../helpers/replayNetwork';
import { useThorchainStatusStore } from '~/stores/thorchainStatus';
import { THORCHAIN_ACTIONS } from '~/util/thorchainStatus';

const MINUTE = 60 * 1000;
const recordedInbound = findEntry('/inbound_addresses', statusCapture);
const recordedHeight = Number(recordedInbound.headers['grpc-metadata-x-cosmos-block-height']);
const recordedTime = Number(recordedInbound.headers['x-server-time']);
const recordedRpc = findEntry('/thorchain_rpc/status', statusCapture).body;

describe('thorchainStatus store', () => {
  let network: ReturnType<typeof replayNetwork>;
  const store = () => useThorchainStatusStore();
  const asset = (name: string) => assetFromStringEx(name);

  beforeEach(() => {
    network = replayNetwork({ capture: statusCapture });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    store().$reset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    store().$reset();
    network.restore();
  });

  it('makes two requests and does not repeat them while the status is fresh', async () => {
    await Promise.all([store().fetchStatus(), store().fetchStatus()]); // the second one is made before the response
    expect(network.calls.map(({ url }) => url.split('/').pop())).toEqual(['mimir', 'inbound_addresses']);

    vi.setSystemTime(Date.now() + 4 * MINUTE);
    await store().fetchStatus();
    expect(network.calls).toHaveLength(2);

    vi.setSystemTime(Date.now() + 2 * MINUTE);
    await store().fetchStatus();
    expect(network.calls).toHaveLength(4);

    await store().fetchStatus({ force: true });
    expect(network.calls).toHaveLength(6);
  });

  it('lets everybody wait for the request which is already made', async () => {
    store().fetchStatus();
    await store().fetchStatus({ force: true });

    expect(store().pausedChains).toHaveLength(2);
    expect(network.calls).toHaveLength(2);
  });

  it('tells which assets are paused, for every type of the asset', async () => {
    expect(store().isPaused('swap', asset('BTC.BTC'))).toBe(false); // not known yet

    await store().fetchStatus();

    expect(store().pausedChains.map(({ chain }) => chain)).toEqual(['BTC', 'GAIA']);
    for (const name of ['BTC.BTC', 'BTC~BTC', 'BTC-BTC', 'GAIA~ATOM']) {
      expect(store().isPaused('swap', asset(name)), name).toBe(true);
    }
    for (const name of ['THOR.RUNE', 'LTC.LTC', 'ETH~ETH', 'THOR.TCY']) {
      expect(store().isPaused('swap', asset(name)), name).toBe(false);
    }
    expect(store().isPaused('swap')).toBe(false);
    expect(store().isPaused('payout', asset('GAIA~ATOM'))).toBe(true);
    expect(store().isPaused('payout', asset('BTC~BTC'))).toBe(false);
    expect(store().isPaused('tradeWithdraw', asset('BTC~BTC'))).toBe(false);
  });

  it('does not treat RUNE as waiting for a payout', async () => {
    network.override('/mimir', { ...findEntry('/mimir', statusCapture).body, HALTSIGNING: 1 });

    await store().fetchStatus();

    expect(store().isPaused('payout')).toBe(true);
    expect(store().isPaused('payout', asset('LTC.LTC'))).toBe(true);
    expect(store().isPaused('payout', asset('THOR.RUNE'))).toBe(false);
  });

  it('knows assets which are paused separately', async () => {
    network.override('/mimir', { ...findEntry('/mimir', statusCapture).body, HALTTCYTRADING: 1 });

    await store().fetchStatus();

    expect(store().isPaused('swap', asset('THOR.TCY'))).toBe(true);
    expect(store().isPaused('swap', asset('THOR.RUNE'))).toBe(false);
  });

  it('pauses only secured assets with their switch', async () => {
    network.override('/mimir', { ...findEntry('/mimir', statusCapture).body, HALTSECUREDGLOBAL: 1 });

    await store().fetchStatus();

    expect(store().isPaused('swap', asset('LTC-LTC'))).toBe(true);
    expect(store().isPaused('swap', asset('LTC~LTC'))).toBe(false);
    expect(store().isPaused('swap', asset('LTC.LTC'))).toBe(false);
    expect(store().isPaused('swap')).toBe(false);
  });

  describe('health', () => {
    const mimir = findEntry('/mimir', statusCapture).body;

    it('asks again on the next page after a failed refresh, also when the previous status is fresh', async () => {
      await store().fetchStatus();
      network.override('/thorchain/', { error: 'bad gateway' }, 502);
      await store().fetchStatus({ force: true });
      expect(store().health).toBe('unavailable');

      network.override('/mimir', mimir);
      network.override('/inbound_addresses', recordedInbound.body);
      await store().fetchStatus();

      expect(store().health).toBe('paused');
    });

    it.each([
      ['only one of the requests has failed', ['/mimir'], 502],
      ['the gateway limits the number of requests', ['/mimir', '/inbound_addresses'], 429]
    ])('is still the last known one when %s, because nodes respond', async (_name, urls, status) => {
      await store().fetchStatus();
      urls.forEach(url => network.override(url, { error: 'error' }, status));

      await store().fetchStatus({ force: true });

      expect(store().hasFailed).toBe(true);
      expect(store().health).toBe('paused');
    });

    it('is still the last known one when the device is offline', async () => {
      await store().fetchStatus();
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
      network.override('/thorchain/', null, 502);

      await store().fetchStatus({ force: true });

      expect(store().hasFailed).toBe(true);
      expect(store().health).toBe('paused');
    });

    it('is not known when the first check has failed, but a node responds', async () => {
      network.override('/mimir', { error: 'bad gateway' }, 502);
      await store().fetchStatus();
      expect(store().health).toBeNull();
    });

    it.each([
      ['HALTCHAINGLOBAL', { HALTCHAINGLOBAL: 1 }],
      ['separate switches', { HALTTRADING: 1, HALTSIGNING: 1, HALTTHORCHAIN: 1 }]
    ])('is unavailable when everything is paused with %s', async (_name, switches) => {
      network.override('/mimir', { ...mimir, ...switches });
      await store().fetchStatus();
      expect(store().health).toBe('unavailable');
    });
  });

  describe('when there is no new block between the responses', () => {
    /** The last block was made the given number of seconds before the response */
    function respondWithLastBlock(age: number, syncInfo = {}) {
      const headers = { 'grpc-metadata-x-cosmos-block-height': String(recordedHeight), 'x-server-time': String(recordedTime) };
      network.override('/mimir', findEntry('/mimir', statusCapture).body, 200, headers);
      network.override('/inbound_addresses', recordedInbound.body, 200, headers);
      network.override('/thorchain_rpc/status', {
        ...recordedRpc,
        result: {
          ...recordedRpc.result,
          sync_info: {
            ...recordedRpc.result.sync_info,
            latest_block_height: String(recordedHeight),
            // the same format with nanoseconds as in the recorded response
            latest_block_time: new Date((recordedTime - age) * 1000).toISOString().replace('Z', '123456Z'),
            ...syncInfo
          }
        }
      });
    }

    it('notices already the first time that THORChain has stopped, and pauses everything', async () => {
      respondWithLastBlock(3600);

      await store().fetchStatus();

      expect(network.calls).toHaveLength(3);
      expect(store().isStalled).toBe(true);
      expect(store().height).toBe(recordedHeight);
      for (const action of THORCHAIN_ACTIONS) {
        expect(store().isPaused(action, asset('LTC.LTC')), action).toBe(true);
      }

      respondWithLastBlock(6);
      await store().fetchStatus({ force: true });
      expect(store().isStalled).toBe(false);
      expect(store().isPaused('swap', asset('LTC.LTC'))).toBe(false);
    });

    it.each([
      ['the last block is new', 119, {}],
      ['the asked node is still catching up', 3600, { catching_up: true }],
      ['the asked node is behind the others', 3600, { latest_block_height: String(recordedHeight - 1) }]
    ])('does not report it when %s', async (_name, age, syncInfo) => {
      respondWithLastBlock(age, syncInfo);

      await store().fetchStatus();

      expect(store().isStalled).toBe(false);
    });

    it('remembers the stop until a newer block appears, also when the last block can not be checked again', async () => {
      respondWithLastBlock(3600);
      await store().fetchStatus();
      expect(store().isStalled).toBe(true);

      network.override('/thorchain_rpc/status', { error: 'bad gateway' }, 502);
      await store().fetchStatus({ force: true });
      expect(store().isStalled).toBe(true);

      const headers = { 'grpc-metadata-x-cosmos-block-height': String(recordedHeight + 1), 'x-server-time': String(recordedTime + 300) };
      network.override('/mimir', findEntry('/mimir', statusCapture).body, 200, headers);
      network.override('/inbound_addresses', recordedInbound.body, 200, headers);
      await store().fetchStatus({ force: true });
      expect(store().isStalled).toBe(false);
    });

    it('does not trust a stuck node when another one has already responded with a newer block', async () => {
      respondWithLastBlock(3600);
      network.override('/mimir', findEntry('/mimir', statusCapture).body, 200, {
        'grpc-metadata-x-cosmos-block-height': String(recordedHeight + 500),
        'x-server-time': String(recordedTime - 5)
      });

      await store().fetchStatus();

      expect(network.calls).toHaveLength(3);
      expect(store().isStalled).toBe(false);
    });

    it('still shows pauses when time of the last block is not known', async () => {
      respondWithLastBlock(3600);
      network.override('/thorchain_rpc/status', { error: 'bad gateway' }, 502);

      await store().fetchStatus();

      expect(store().isStalled).toBe(false);
      expect(store().hasFailed).toBe(false);
      expect(store().pausedChains).toHaveLength(2);
    });
  });

  it('works when the gateway does not send the height', async () => {
    network.override('/mimir', findEntry('/mimir', statusCapture).body, 200, {});
    network.override('/inbound_addresses', recordedInbound.body, 200, {});

    await store().fetchStatus();

    expect(store().height).toBeNull();
    expect(store().isStalled).toBe(false);
    expect(store().pausedChains.map(({ chain }) => chain)).toEqual(['BTC', 'GAIA']);
  });

  it.each([
    ['is an error', { error: 'bad gateway' }, 502],
    ['has a different format', '<html></html>', 200]
  ])('keeps the previous status when the response %s, and asks again on the next page', async (_name, body, status) => {
    await store().fetchStatus();
    const previous = store().status;
    network.override('/inbound_addresses', body, status);
    vi.setSystemTime(Date.now() + 6 * MINUTE);

    await store().fetchStatus();
    expect(store().hasFailed).toBe(true);
    expect(store().isLoading).toBe(false);
    expect(store().status).toEqual(previous);

    network.override('/inbound_addresses', recordedInbound.body);
    await store().fetchStatus();
    expect(store().hasFailed).toBe(false);
  });
});
