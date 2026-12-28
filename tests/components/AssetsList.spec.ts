import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { type AnyAsset, assetFromString, baseAmount } from '@xchainjs/xchain-util';
import { useNuxtApp } from '#imports';
import { UApp } from '#components';
import { findEntry, replayNetwork, securedAssetsCapture as capture } from '../helpers/replayNetwork';
import { thorchainCache } from '~/api/thorchainMidgard';
import AssetCard from '~/components/AssetCard.vue';
import AssetsList from '~/components/AssetsList.vue';
import RefreshChainBalanceButton from '~/components/RefreshChainBalanceButton.vue';
import { usePoolsStore } from '~/stores/pools';
import { useWalletStore } from '~/stores/wallet';
import { formatUsdPrice, formatUsdValue } from '~/util/usdFormat';

describe('list of assets in the wallet', () => {
  let network: ReturnType<typeof replayNetwork>;
  let wrapper: VueWrapper;

  const btcPrice = Number(findEntry('/thorchain/pools', capture).body.find(({ asset }: { asset: string }) => asset === 'BTC.BTC').asset_tor_price) / 1e8;
  const locale = () => useNuxtApp().$i18n.locale.value;
  const cards = () => wrapper.findAllComponents(AssetCard);

  async function mountList(balances: [string, number][]) {
    useWalletStore().$patch({
      isSignedIn: true,
      thorAddress: capture.address,
      thorBalances: balances.map(([asset, amount]) => ({ asset: assetFromString(asset) as AnyAsset as any, amount: baseAmount(amount, 8) }))
    });
    wrapper = await mountSuspended(defineComponent({ render: () => h(UApp, null, { default: () => h(AssetsList, { isSidebarOpen: true }) }) }));
  }

  beforeEach(() => {
    network = replayNetwork({ capture });
    // the library keeps pools for a few seconds, which is longer than a test
    (thorchainCache as any).poolCache.cacheTimestamp = undefined;
    usePoolsStore().$reset();
    useWalletStore().$reset();
  });
  afterEach(() => {
    wrapper.unmount();
    vi.restoreAllMocks();
    usePoolsStore().$reset();
    useWalletStore().$reset();
    network.restore();
  });

  it('shows the price and the value of the asset', async () => {
    await usePoolsStore().fetchPools();
    await mountList([['BTC~BTC', 2_000_000]]);

    expect(cards()[0].text()).toContain('0.02000000');
    expect(cards()[0].find('[data-test=usd-price]').text()).toBe(useNuxtApp().$i18n.t('usdPrice', { price: formatUsdPrice(btcPrice, locale()) }));
    expect(cards()[0].find('[data-test=usd-value]').text()).toBe(formatUsdValue(0.02 * btcPrice, locale()));
  });

  it('shows only the price when there are no coins', async () => {
    await usePoolsStore().fetchPools();
    await mountList([['THOR.RUNE', 0]]);

    expect(cards()[0].find('[data-test=usd-price]').exists()).toBe(true);
    expect(cards()[0].find('[data-test=usd-value]').exists()).toBe(false);
  });

  it('shows balances also when prices are not known', async () => {
    await mountList([['BTC~BTC', 2_000_000]]);

    expect(cards()[0].text()).toContain('0.02000000');
    expect(cards()[0].text()).not.toContain('$');
  });

  it('loads prices with one request when a chain is refreshed, and not when the list is opened', async () => {
    const fetchChainBalance = vi.spyOn(useWalletStore(), 'fetchChainBalance').mockResolvedValue(undefined);
    await mountList([['BTC~BTC', 2_000_000]]);
    await flushPromises();
    expect(network.calls).toHaveLength(0);

    await wrapper.findComponent(RefreshChainBalanceButton).find('button').trigger('click');
    await expect.poll(() => cards()[0].find('[data-test=usd-value]').exists()).toBe(true);

    expect(fetchChainBalance).toHaveBeenCalledExactlyOnceWith('THOR');
    expect(network.callsTo('/thorchain/pools')).toHaveLength(1);
  });
});
