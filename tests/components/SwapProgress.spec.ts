import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { assetFromStringEx } from '@xchainjs/xchain-util';
import { defineComponent, h } from 'vue';
import { type Capture, type CaptureEntry, replayNetwork } from '../helpers/replayNetwork';
import { useNuxtApp } from '#imports';
import { UApp } from '#components';
import { MIDGARD_URL } from '~/api/thorchainEndpoints';
import DashboardLayout from '~/layouts/dashboard.vue';
import SwapPage from '~/pages/swap.vue';
import { useSwapStore } from '~/stores/swap';
import { useThorchainStatusStore } from '~/stores/thorchainStatus';
import { useTransactionsStore } from '~/stores/transactions';
import { useWalletStore } from '~/stores/wallet';

const WALLET = 'thor1wallet';
const sentSwap = {
  hash: 'SWAPHASH',
  fromAsset: assetFromStringEx('BTC~BTC'),
  toAsset: assetFromStringEx('LTC~LTC'),
  amount: '0.01',
  expectedOutput: '8.98',
  destinationAddress: WALLET,
  durationSeconds: 6
};
const createSide = (asset: string, amount: string, txID = 'SWAPHASH') => [{ address: WALLET, coins: [{ asset, amount }], txID }];
const pending = {
  type: 'swap', status: 'pending', date: '1797955868829447584', height: '29209504', in: createSide('BTC~BTC', '1000000'), out: [] as object[], metadata: { swap: { memo: `=:LTC~LTC:${WALLET}` } }
};
const done = { ...pending, status: 'success', out: [...createSide('LTC~LTC', '897000000', ''), ...createSide('LTC~LTC', '897000000')] };
// Midgard leaves refunds of trade assets pending
const refund = { ...pending, type: 'refund', metadata: { refund: { txType: 'swap', reason: 'emit asset 1 less than price limit 2' } } };

const address = `address=${WALLET}`;
const createEntry = (query: string): CaptureEntry => ({
  phase: 'swap', method: 'GET', url: `${MIDGARD_URL}/v2/actions?${query}`, status: 200, ttfbMs: 0, durationMs: 0, body: { actions: [], count: '0', meta: { nextPageToken: '' } }
});
const FIRST_PAGE = 'limit=10&nextPageToken=9223372036854775807';
const capture: Capture = {
  address: WALLET,
  entries: [createEntry(`txid=SWAPHASH&${FIRST_PAGE}`), createEntry(`${address}&${FIRST_PAGE}`), createEntry(`${address}&limit=50`)]
};

describe('swap page after the swap is sent', () => {
  let network: ReturnType<typeof replayNetwork>;
  let wrapper: VueWrapper;
  let walletStore: ReturnType<typeof useWalletStore>;
  let swapStore: ReturnType<typeof useSwapStore>;

  const t = (key: string, params = {}) => useNuxtApp().$i18n.t(key, params);
  const find = (name: string) => wrapper.find(`[data-test="${name}"]`);

  async function mountPage() {
    wrapper = await mountSuspended(defineComponent({ render: () => h(UApp, null, { default: () => h(DashboardLayout, null, { default: () => h(SwapPage) }) }) }));
    await vi.waitFor(() => expect(useTransactionsStore().totals.all).toBe(0)); // the last request of the layout
  }

  /** Time in which the layout asks for the swap once */
  async function waitForRefresh(body: object, httpStatus = 200) {
    network.override('txid=SWAPHASH', body, httpStatus);
    vi.advanceTimersByTime(6_000);
    await Promise.all(vi.mocked(swapStore.refreshSwap).mock.results.map(({ value }) => value));
    await flushPromises();
  }

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    network = replayNetwork({ capture });
    walletStore = useWalletStore();
    swapStore = useSwapStore();
    walletStore.$reset();
    swapStore.$reset();
    walletStore.$patch({ isSignedIn: true, thorAddress: WALLET });
    vi.spyOn(walletStore, 'fetchAllBalances').mockResolvedValue(undefined);
    vi.spyOn(useTransactionsStore(), 'refreshPage').mockResolvedValue(undefined);
    vi.spyOn(useThorchainStatusStore(), 'fetchStatus').mockResolvedValue(undefined);
    vi.spyOn(swapStore, 'refreshSwap');
    swapStore.sentSwap = { ...sentSwap };
    await mountPage();
  });
  afterEach(() => {
    wrapper.unmount();
    vi.restoreAllMocks();
    vi.useRealTimers();
    walletStore.$reset();
    swapStore.$reset();
    useTransactionsStore().clear();
    network.restore();
  });

  it('follows the swap until the coins are paid out, without any action of the user', async () => {
    expect(find('swap-progress').text()).toContain(t('swapProgress.statuses.confirming'));
    expect(find('swap-progress').text()).toContain('≈ 8.98 LTC');
    expect(find('swap-progress').text()).toContain(WALLET);
    await waitForRefresh({ actions: [] });
    expect(swapStore.swapStatus).toBe('confirming');
    expect(walletStore.fetchAllBalances).not.toHaveBeenCalled();

    await waitForRefresh({ actions: [pending] });
    expect(find('swap-progress').text()).toContain(t('swapProgress.statuses.swapping'));
    expect(walletStore.fetchAllBalances).toHaveBeenCalledTimes(1);

    await waitForRefresh({ actions: [done] });
    expect(find('swap-progress').text()).toContain(t('swapProgress.statuses.success'));
    expect(find('swap-progress').text()).toContain('8.97 LTC');
    expect(find('swap-progress').text()).not.toContain('8.98');
    expect(find('steps').exists()).toBe(false);
    expect(walletStore.fetchAllBalances).toHaveBeenCalledTimes(2);
    expect(useTransactionsStore().refreshPage).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(60_000);
    expect(network.callsTo('txid=SWAPHASH')).toHaveLength(3);
  });

  it('explains a refund', async () => {
    await waitForRefresh({ actions: [refund] });

    expect(find('swap-progress').text()).toContain(t('swapProgress.statuses.refunded'));
    expect(find('swap-progress').text()).toContain('emit asset 1 less than price limit 2');
    expect(find('swap-progress').text()).not.toContain(WALLET); // coins do not go to the destination address
    expect(swapStore.isSwapInProgress).toBe(false);
  });

  it('tells about a refund of a part of the coins', async () => {
    await waitForRefresh({ actions: [refund, done] });

    expect(find('swap-progress').text()).toContain(t('swapProgress.statuses.success'));
    expect(find('swap-progress').text()).toContain(t('memoless.partlyRefunded'));
  });

  it('continues after a failed request', async () => {
    await waitForRefresh({ error: 'bad request' }, 400);
    expect(swapStore.swapStatus).toBe('confirming');

    await waitForRefresh({ actions: [done] });
    expect(swapStore.swapStatus).toBe('success');
  });

  it('ignores a late response after the wallet is closed', async () => {
    network.override('txid=SWAPHASH', { actions: [done] });
    const refreshing = swapStore.refreshSwap();
    walletStore.logoutAndPersistKeystore();
    await refreshing;

    expect(swapStore.sentSwap).toBeNull();
    expect(walletStore.fetchAllBalances).not.toHaveBeenCalled();
  });

  it('allows to start a new swap', async () => {
    await find('new-swap').trigger('click');

    expect(find('swap-progress').exists()).toBe(false);
    expect(wrapper.text()).toContain(t('estimateSwap'));
  });

  it('is shown again when the user comes back, but not after the result was seen', async () => {
    wrapper.unmount();
    expect(swapStore.sentSwap).not.toBeNull();

    await mountPage();
    await waitForRefresh({ actions: [done] });
    wrapper.unmount();

    expect(swapStore.sentSwap).toBeNull();
  });
});
