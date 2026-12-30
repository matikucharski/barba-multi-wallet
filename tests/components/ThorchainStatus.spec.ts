import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import { type Component, defineComponent, h } from 'vue';
import { useNuxtApp, useRouter } from '#imports';
import { UApp, USelectMenu } from '#components';
import { ThorchainAMM } from '@xchainjs/xchain-thorchain-amm';
import { type AnyAsset, assetFromStringEx, assetToString, baseAmount } from '@xchainjs/xchain-util';
import { findEntry, replayNetwork, statusCapture } from '../helpers/replayNetwork';
import AssetsList from '~/components/AssetsList.vue';
import DepositAssetForm from '~/components/DepositAssetForm.vue';
import MemolessSwapForm from '~/components/MemolessSwapForm.vue';
import SwapForm from '~/components/SwapForm.vue';
import ThorchainStatus from '~/components/ThorchainStatus.vue';
import ThorchainStatusDot from '~/components/ThorchainStatusDot.vue';
import WithdrawAssetForm from '~/components/WithdrawAssetForm.vue';
import DashboardLayout from '~/layouts/dashboard.vue';
import { usePoolsStore } from '~/stores/pools';
import { useThorchainStatusStore } from '~/stores/thorchainStatus';
import { useTransactionsStore } from '~/stores/transactions';
import { useWalletStore } from '~/stores/wallet';
import { THORCHAIN_ACTIONS, type ThorchainAction } from '~/util/thorchainStatus';

mockNuxtImport('navigateTo', () => vi.fn());
// prices of a chosen pair are not a part of these tests
vi.mock('~/api/thorchainMidgard', async (original) => {
  const api = await original<any>();
  api.thorchainQuery.convert = async (amount: unknown) => amount;
  return api;
});

// the public test vector of BIP39
const TEST_SEED = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const recordedMimir = findEntry('/mimir', statusCapture).body;
const recordedInbounds = findEntry('/inbound_addresses', statusCapture).body as any[];
const working = recordedInbounds.map(inbound => ({ ...inbound, halted: false, chain_trading_paused: false }));

describe('status of THORChain', () => {
  let network: ReturnType<typeof replayNetwork>;
  let wrapper: VueWrapper;
  const statusStore = () => useThorchainStatusStore();

  function t(key: string, params = {}): string {
    return useNuxtApp().$i18n.t(key, params);
  }
  const alertTitle = (name: string, params = {}) => t(`thorchainStatus.alerts.${name}.title`, params);
  const test = (name: string) => wrapper.find(`[data-test="${name}"]`);
  const button = (label: string) => wrapper.findAll('button').find(element => element.text() === label);
  const isDisabled = (label: string) => button(label).attributes('disabled') !== undefined;

  async function mount(component: Component, props = {}): Promise<any> {
    wrapper?.unmount();
    wrapper = await mountSuspended(defineComponent({ render: () => h(UApp, null, { default: () => h(component, props) }) }));
    return wrapper.findComponent(component).vm;
  }
  /** Status in which only the given actions are paused */
  function pause(chain: string, ...paused: ThorchainAction[]) {
    statusStore().status = { network: [], chains: [{ chain, paused }], assets: [] };
  }

  beforeEach(() => {
    network = replayNetwork({ capture: statusCapture });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
    statusStore().$reset();
    usePoolsStore().$reset();
    useWalletStore().$reset();
    useWalletStore().$patch({
      isSignedIn: true,
      thorAddress: 'thor1prh3ue5nd4he254eyg3vq4lxvzed65afp9prv9qvdl2cwfq6xcnqah3aet',
      chainsToShow: ['THOR', 'BTC', 'LTC'],
      thorBalances: ['THOR.RUNE', 'BTC~BTC', 'LTC-LTC'].map(asset => ({ asset: assetFromStringEx(asset) as any, amount: baseAmount(500_000_000, 8) })),
      btcBalances: [{ asset: assetFromStringEx('BTC.BTC') as any, amount: baseAmount(500_000_000, 8) }],
      ltcBalances: [{ asset: assetFromStringEx('LTC.LTC') as any, amount: baseAmount(500_000_000, 8) }]
    });
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.restoreAllMocks();
    statusStore().$reset();
    usePoolsStore().$reset();
    useWalletStore().$reset();
    network.restore();
  });

  describe('overview', () => {
    it('lists what is paused on every chain, and chains which work', async () => {
      await statusStore().fetchStatus();
      await mount(ThorchainStatus);

      expect(test('summary').text()).toContain(t('thorchainStatus.summary.partlyPaused.title'));
      const rows = test('paused').findAll('li').map(row => row.text());
      expect(rows).toHaveLength(2);
      const label = (name: string) => t(`thorchainStatus.actions.${name}`);
      expect(rows[0]).toContain('Bitcoin');
      for (const name of ['swap', 'deposit', 'securedWithdraw']) {
        expect(rows[0]).toContain(label(name));
      }
      expect(rows[0]).not.toContain(label('payout'));
      expect(rows[1]).toContain('Cosmos Hub');
      expect(rows[1]).toContain(label('payout'));
      expect(wrapper.text()).toContain(t('thorchainStatus.payoutExplanation'));
      expect(test('working').findAll('li')).toHaveLength(11);
    });

    it('says that everything works', async () => {
      network.override('/inbound_addresses', working);
      network.override('/mimir', { ...recordedMimir, HALTSIGNINGGAIA: 0, HALTSIGNINGBTC: 0 });
      await statusStore().fetchStatus();
      await mount(ThorchainStatus);

      expect(test('summary').text()).toContain(t('thorchainStatus.summary.working.title'));
      expect(test('paused').exists()).toBe(false);
      expect(test('working').findAll('li')).toHaveLength(13);
    });

    it('says that swaps are paused on all chains', async () => {
      network.override('/inbound_addresses', working.map(inbound => ({ ...inbound, halted: true, global_trading_paused: true })));
      await statusStore().fetchStatus();
      await mount(ThorchainStatus);

      expect(test('summary').text()).toContain(t('thorchainStatus.summary.swapsPaused.title'));
      expect(test('paused').text()).toContain(t('thorchainStatus.allChains'));
      expect(test('working').exists()).toBe(false);
    });

    it('does not say that chains work normally when something is paused on all of them', async () => {
      network.override('/inbound_addresses', working);
      network.override('/mimir', { ...recordedMimir, HALTSIGNINGGAIA: 0, HALTSIGNING: 1 });
      await statusStore().fetchStatus();
      await mount(ThorchainStatus);

      expect(test('paused').text()).toContain(t('thorchainStatus.allChains'));
      expect(test('working').findAll('li')).toHaveLength(13);
      expect(wrapper.text()).toContain(t('thorchainStatus.noOtherPauses'));
      expect(wrapper.text()).not.toContain(t('thorchainStatus.workingNormally'));
    });

    it('names a pause which concerns only swaps of secured assets', async () => {
      network.override('/mimir', { ...recordedMimir, HALTSECUREDGLOBAL: 1 });
      await statusStore().fetchStatus();
      await mount(ThorchainStatus);

      expect(test('summary').text()).toContain(t('thorchainStatus.summary.partlyPaused.title'));
      expect(test('paused').findAll('li')[0].text()).toContain(t('thorchainStatus.actions.securedSwap'));
    });

    it('says that THORChain has stopped', async () => {
      await statusStore().fetchStatus();
      statusStore().isStalled = true;
      await mount(ThorchainStatus);

      expect(test('summary').text()).toContain(t('thorchainStatus.summary.stalled.title'));
      expect(test('working').exists()).toBe(false);
    });

    it('says that THORChain does not respond', async () => {
      network.override('/thorchain/', { error: 'bad gateway' }, 502);
      await statusStore().fetchStatus();
      await mount(ThorchainStatus);
      expect(test('summary').text()).toContain(t('thorchainStatus.summary.unresponsive.title'));
    });

    it('says that the status is not known when a node responds, but the status can not be read', async () => {
      network.override('/mimir', { error: 'bad gateway' }, 502);
      await statusStore().fetchStatus();
      await mount(ThorchainStatus);
      expect(test('summary').text()).toContain(t('thorchainStatus.summary.unknown.title'));
    });

    it('says when the shown status could not be refreshed', async () => {
      await statusStore().fetchStatus();
      network.override('/mimir', { error: 'bad gateway' }, 502);
      await statusStore().fetchStatus({ force: true });
      await mount(ThorchainStatus);

      expect(test('summary').text()).toContain(t('thorchainStatus.summary.partlyPaused.title'));
      expect(test('paused').exists()).toBe(true);
      expect(test('updated').text()).toContain(t('thorchainStatus.refreshFailed'));

      network.override('/inbound_addresses', { error: 'bad gateway' }, 502);
      await statusStore().fetchStatus({ force: true });
      await flushPromises();
      expect(test('summary').text()).toContain(t('thorchainStatus.summary.unresponsive.title'));
      expect(test('working').exists()).toBe(false);
    });

    it('lists assets with an inactive pool, already known from prices', async () => {
      await statusStore().fetchStatus();
      usePoolsStore().inactivePools = ['ETH.LINK-0X514910771AF9CA656AF840DFF83E8264ECF986CA'];
      const requests = network.calls.length;
      await mount(ThorchainStatus);

      expect(test('inactive-assets').text()).toBe('ETH.LINK');
      expect(network.calls).toHaveLength(requests);
    });
  });

  describe('dot in the menu', () => {
    const dot = () => wrapper.find('[role=img]');
    const expectDot = (color: string, health: string) => {
      expect(dot().classes()).toContain(color);
      expect(dot().attributes('aria-label')).toBe(t(`thorchainStatus.short.${health}`));
    };

    it('is not shown until the status is known', async () => {
      await mount(ThorchainStatusDot);
      expect(dot().exists()).toBe(false);
    });

    it('is green when everything works', async () => {
      pause('BTC');
      await mount(ThorchainStatusDot);
      expectDot('bg-success', 'working');
    });

    it.each([
      ['any action of any chain', { network: [], chains: [{ chain: 'GAIA', paused: ['payout'] }], assets: [] }],
      ['swaps on all chains', { network: ['swap'], chains: [], assets: [] }],
      ['swaps of a single asset', { network: [], chains: [], assets: ['THOR.TCY'] }]
    ])('is yellow when THORChain has paused %s', async (_name, status) => {
      statusStore().status = status as any;
      await mount(ThorchainStatusDot);
      expectDot('bg-warning', 'paused');
    });

    it('is red when nothing can be done', async () => {
      statusStore().status = { network: [...THORCHAIN_ACTIONS], chains: [], assets: [] };
      await mount(ThorchainStatusDot);
      expectDot('bg-error', 'unavailable');

      pause('BTC');
      statusStore().isStalled = true;
      await flushPromises();
      expectDot('bg-error', 'unavailable');
    });

    it('is red when no node responds, until one of them does', async () => {
      await statusStore().fetchStatus();
      await mount(ThorchainStatusDot);
      expectDot('bg-warning', 'paused');

      network.override('/thorchain/', { error: 'bad gateway' }, 502);
      await statusStore().fetchStatus({ force: true });
      await flushPromises();
      expectDot('bg-error', 'unavailable');

      network.override('/mimir', recordedMimir);
      network.override('/inbound_addresses', recordedInbounds);
      await statusStore().fetchStatus({ force: true });
      await flushPromises();
      expectDot('bg-warning', 'paused');
    });
  });

  describe('forms', () => {
    async function openSwap(from: string, to: string) {
      const form = await mount(SwapForm);
      form.inputAsset = assetFromStringEx(from);
      form.outputAsset = assetFromStringEx(to);
      form.inputAmount = 1;
      await flushPromises();
    }

    it('explain a paused swap and do not allow to estimate it', async () => {
      pause('BTC', 'swap');
      await openSwap('BTC~BTC', 'LTC~LTC');
      expect(wrapper.text()).toContain(alertTitle('swap', { ticker: 'BTC' }));
      expect(isDisabled(t('estimateSwap'))).toBe(true);

      statusStore().$reset(); // THORChain has resumed it
      await flushPromises();
      expect(wrapper.text()).not.toContain(alertTitle('swap', { ticker: 'BTC' }));
      expect(isDisabled(t('estimateSwap'))).toBe(false);
    });

    it('warn about a payout which would wait, but only when coins leave THORChain', async () => {
      pause('BTC', 'payout');
      await openSwap('THOR.RUNE', 'BTC.BTC');
      expect(wrapper.text()).toContain(alertTitle('payout', { network: 'Bitcoin' }));
      expect(isDisabled(t('estimateSwap'))).toBe(false);

      await openSwap('THOR.RUNE', 'BTC~BTC');
      expect(wrapper.text()).not.toContain(alertTitle('payout', { network: 'Bitcoin' }));
    });

    it('do not allow to choose a paused asset', async () => {
      pause('BTC', 'swap');
      await mount(SwapForm);

      const items = wrapper.findAllComponents(USelectMenu as any).filter(menu => menu.props('items')?.[0]?.asset)[0]
        .props('items') as { asset: AnyAsset, disabled: boolean, reason?: string }[];
      expect(items.filter(item => item.disabled).map(item => [assetToString(item.asset), item.reason])).toEqual([['BTC~BTC', t('thorchainStatus.short.swap')]]);
    });

    it('explain a paused deposit of the chosen type', async () => {
      pause('BTC', 'tradeDeposit');
      const form = await mount(DepositAssetForm);
      form.inputAmount = 1;
      await flushPromises();
      expect(isDisabled(t('estimateDeposit'))).toBe(false); // the secured asset is chosen first

      form.targetType = assetFromStringEx('BTC~BTC').type;
      await flushPromises();
      expect(wrapper.text()).toContain(alertTitle('deposit', { ticker: 'BTC' }));
      expect(isDisabled(t('estimateDeposit'))).toBe(true);
    });

    it('explain a paused withdrawal and warn when only its payout would wait', async () => {
      pause('BTC', 'tradeWithdraw', 'payout');
      const form = await mount(WithdrawAssetForm);
      expect(assetToString(form.inputAsset)).toBe('BTC~BTC');
      form.inputAmount = 1;
      await flushPromises();
      expect(wrapper.text()).toContain(alertTitle('withdraw', { ticker: 'BTC' }));
      expect(isDisabled(t('estimateWithdraw'))).toBe(true);

      pause('BTC', 'payout');
      await flushPromises();
      expect(wrapper.text()).toContain(alertTitle('payout', { network: 'Bitcoin' }));
      expect(isDisabled(t('estimateWithdraw'))).toBe(false);
    });

    it('explain paused swaps from another wallet', async () => {
      statusStore().status = { network: ['memoless'], chains: [], assets: [] };
      await mount(MemolessSwapForm);
      expect(wrapper.text()).toContain(alertTitle('memoless'));
    });

    it('do not allow a swap from another wallet when its payout would wait', async () => {
      const form = await mount(MemolessSwapForm);
      Object.assign(form, { fromAsset: assetFromStringEx('BTC.BTC'), toAsset: assetFromStringEx('LTC.LTC') });
      await flushPromises();
      Object.assign(form, { amount: '1', destinationAddress: 'ltc1', refundAddress: 'bc1' });
      await flushPromises();
      expect(form.canQuote).toBe(true);

      pause('LTC', 'payout');
      await flushPromises();
      expect(wrapper.text()).toContain(alertTitle('payout', { network: 'Litecoin' }));
      expect(wrapper.text()).toContain(t('memoless.errors.payoutsPaused', { details: 'Litecoin' }));
      expect(form.canQuote).toBe(false);
    });

    it('do not send anything when a pause starts after the estimate', async () => {
      const deposit = await mount(DepositAssetForm);
      deposit.targetType = assetFromStringEx('BTC~BTC').type;
      deposit.inputAmount = 1;
      await flushPromises();
      deposit.isEstimationFine = true;
      await flushPromises();
      expect(isDisabled(t('depositToTradeAccount'))).toBe(false);
      pause('BTC', 'tradeDeposit');
      await flushPromises();
      expect(isDisabled(t('depositToTradeAccount'))).toBe(true);

      statusStore().$reset();
      const withdraw = await mount(WithdrawAssetForm);
      withdraw.inputAmount = 1;
      await flushPromises();
      withdraw.isEstimationFine = true;
      await flushPromises();
      expect(isDisabled(t('withdraw'))).toBe(false);
      pause('BTC', 'tradeWithdraw');
      await flushPromises();
      expect(isDisabled(t('withdraw'))).toBe(true);

      statusStore().$reset();
      const swap = await mount(SwapForm);
      Object.assign(swap, { inputAsset: assetFromStringEx('BTC~BTC'), outputAsset: assetFromStringEx('LTC~LTC'), inputAmount: 1 });
      await flushPromises();
      swap.isEstimationValid = true;
      expect(swap.canDoSwap()).toBe(true);
      pause('BTC', 'swap');
      expect(swap.canDoSwap()).toBe(false);
    });

    it.each([
      ['is not sent when THORChain has just paused it', { 'HALTTRADEDEPOSIT-BTC': 1 }, 0],
      ['is sent when it is not paused', {}, 1]
    ])('trade deposit %s', async (_name, mimir, sent) => {
      const addToTradeAccount = vi.spyOn(ThorchainAMM.prototype, 'addToTradeAccount').mockResolvedValue({ hash: 'HASH', url: '' });
      network.override('/inbound_addresses', working);
      network.override('/mimir', { ...recordedMimir, ...mimir });
      const form = await mount(DepositAssetForm);
      form.targetType = assetFromStringEx('BTC~BTC').type;
      form.inputAmount = 1;
      await flushPromises();

      await form.depositAsset(TEST_SEED);

      expect(addToTradeAccount).toHaveBeenCalledTimes(sent);
      expect(form.txError).toBe(sent ? null : alertTitle('deposit', { ticker: 'BTC' }));
    });

    it('trade deposit is not sent when it is not possible to check if it is paused', async () => {
      const addToTradeAccount = vi.spyOn(ThorchainAMM.prototype, 'addToTradeAccount').mockResolvedValue({ hash: 'HASH', url: '' });
      network.override('/inbound_addresses', working);
      await statusStore().fetchStatus();
      network.override('/mimir', { error: 'bad gateway' }, 502);
      const form = await mount(DepositAssetForm);
      form.targetType = assetFromStringEx('BTC~BTC').type;
      form.inputAmount = 1;
      await flushPromises();

      await form.depositAsset(TEST_SEED);

      expect(addToTradeAccount).not.toHaveBeenCalled();
      expect(form.txError).toBe(t('thorchainStatus.checkFailed'));
      expect(form.inputAmount).toBe(1);
    });

    it('are blocked when THORChain has stopped', async () => {
      statusStore().isStalled = true;
      await openSwap('BTC~BTC', 'LTC~LTC');
      expect(wrapper.text()).toContain(t('thorchainStatus.summary.stalled.title'));
      expect(isDisabled(t('estimateSwap'))).toBe(true);

      const form = await mount(DepositAssetForm);
      form.inputAmount = 1;
      await flushPromises();
      expect(wrapper.text()).toContain(t('thorchainStatus.summary.stalled.title'));
      expect(isDisabled(t('estimateDeposit'))).toBe(true);
    });

    it('can check again if the pause has ended, without losing the entered values', async () => {
      await statusStore().fetchStatus();
      await openSwap('BTC~BTC', 'LTC~LTC');
      expect(isDisabled(t('estimateSwap'))).toBe(true);

      network.override('/inbound_addresses', working);
      await button(t('thorchainStatus.checkAgain')).trigger('click');
      await vi.waitFor(() => expect(isDisabled(t('estimateSwap'))).toBe(false));

      expect(wrapper.text()).not.toContain(alertTitle('swap', { ticker: 'BTC' }));
    });
  });

  it('is fetched once for all pages', async () => {
    vi.spyOn(useTransactionsStore(), 'loadTransactions').mockResolvedValue(undefined);
    await mount(DashboardLayout);
    await vi.waitFor(() => expect(statusStore().pausedChains).toHaveLength(2));
    expect(wrapper.find('a[href="/status"]').text()).toContain(t('thorchainStatus.title'));

    await useRouter().push('/settings');
    await useRouter().push('/status');
    await flushPromises();

    expect(network.calls.map(({ url }) => url.split('/').pop())).toEqual(['mimir', 'inbound_addresses']);

    // coming back to the tab refreshes it only when it is old
    document.dispatchEvent(new Event('visibilitychange'));
    await flushPromises();
    expect(network.calls).toHaveLength(2);
    statusStore().updatedAt -= 6 * 60 * 1000;
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(network.calls).toHaveLength(4));

    // the connection can come back after the tab is already visible
    await flushPromises();
    statusStore().hasFailed = true;
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(network.calls).toHaveLength(6));
  });

  it('is shown at assets in the wallet, also at trade assets', async () => {
    pause('BTC', 'swap');
    await mount(AssetsList, { isSidebarOpen: true });

    expect(wrapper.findAll('[data-test="paused"]')).toHaveLength(2);
  });
});
