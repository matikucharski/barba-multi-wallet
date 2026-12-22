import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { type Component, defineComponent, h } from 'vue';
import { useNuxtApp } from '#imports';
import { UApp } from '#components';
import { assetFromStringEx, baseAmount } from '@xchainjs/xchain-util';
import AssetInputMenu from '~/components/AssetInputMenu.vue';
import AssetTypeInfoButton from '~/components/AssetTypeInfoButton.vue';
import { useWalletStore } from '~/stores/wallet';

describe('explanation of trade and secured assets', () => {
  let wrapper: VueWrapper;

  function t(key: string, params = {}): string {
    return useNuxtApp().$i18n.t(key, params);
  }

  async function mountInApp(component: Component, props: Record<string, unknown>) {
    wrapper = await mountSuspended(defineComponent({ render: () => h(UApp, null, { default: () => h(component, props, { default: () => 'badge' }) }) }));
  }

  // the dialog is teleported to the body
  const dialog = () => document.querySelector('[role=dialog]');
  const infoButton = () => wrapper.find('button[aria-haspopup=dialog]');

  async function openDialog(asset: string) {
    await mountInApp(AssetTypeInfoButton, { asset: assetFromStringEx(asset) });
    await infoButton().trigger('click');
    await flushPromises();
    await expect.poll(dialog).not.toBeNull();
  }

  beforeEach(() => {
    useWalletStore().$reset();
    useWalletStore().$patch({ thorBalances: [{ asset: assetFromStringEx('BTC-BTC') as any, amount: baseAmount(4_976_273, 8) }] });
  });
  afterEach(() => {
    wrapper.unmount();
    useWalletStore().$reset();
  });

  it.each([
    ['BTC~BTC', 'assetTypeInfo.aboutTrade'],
    ['BTC-BTC', 'assetTypeInfo.aboutSecured']
  ])('is available for %s', async (asset, label) => {
    await mountInApp(AssetTypeInfoButton, { asset: assetFromStringEx(asset) });

    expect(infoButton().attributes('aria-label')).toBe(t(label));
    expect(infoButton().text()).toBe('badge');
  });

  it.each(['BTC.BTC', 'THOR.RUNE', 'BTC/BTC'])('is not available for %s', async (asset) => {
    await mountInApp(AssetTypeInfoButton, { asset: assetFromStringEx(asset) });

    expect(infoButton().exists()).toBe(false);
    expect(wrapper.text()).toContain('badge');
  });

  it('describes the chosen asset and marks the type which the user has', async () => {
    await openDialog('BTC-BTC');

    expect(dialog().textContent).toContain(t('assetTypeInfo.title', { ticker: 'BTC' }));
    expect(dialog().textContent).toContain(t('assetTypeInfo.goalSwap', { chain: 'Bitcoin' }));
    const highlighted = dialog().querySelectorAll('[data-highlighted]');
    expect(highlighted).toHaveLength(1);
    expect(highlighted[0].textContent).toContain(t('securedAsset'));
    expect(highlighted[0].textContent).toContain(t('assetTypeInfo.owned', { amount: 0.04976273, ticker: 'BTC' }));
  });

  it('does not show the amount of an asset which the user does not have', async () => {
    await openDialog('LTC~LTC');

    const [highlighted] = dialog().querySelectorAll('[data-highlighted]');
    expect(highlighted.textContent).toContain(t('tradeAsset'));
    expect(dialog().textContent).not.toContain(t('assetTypeInfo.owned', { amount: '', ticker: '' }).trim());
  });

  it('compares what can be done with both types', async () => {
    await openDialog('BTC~BTC');

    const answers = [...dialog().querySelectorAll('tbody tr')].map(row => [...row.querySelectorAll('td')].map(cell => cell.textContent.trim() === t('assetTypeInfo.yes')));
    expect(answers).toEqual([
      [true, true], // swap
      [true, true], // withdraw
      [false, true], // send
      [false, true], // swap to L1
      [false, true] // use in apps
    ]);
  });

  it('is opened next to the asset field instead of its list', async () => {
    await mountInApp(AssetInputMenu, { modelValue: assetFromStringEx('BTC-BTC'), optionAssets: [assetFromStringEx('BTC-BTC')], balances: [] });

    expect(wrapper.find('button button').exists()).toBe(false);
    await infoButton().trigger('click');
    await expect.poll(dialog).not.toBeNull();
    expect(document.querySelector('[role=listbox]')).toBeNull();
  });

  it.each(['assetTypeInfo', 'inactivePool'])('is translated to every language (%s)', (group) => {
    const { messages } = useNuxtApp().$i18n;
    const keys = (locale: string) => Object.keys((messages.value as any)[locale][group]).sort();

    expect(keys('pl')).toEqual(keys('en'));
  });
});
