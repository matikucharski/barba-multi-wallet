import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { defineComponent, h } from 'vue';
import { UApp, UDashboardGroup } from '#components';
import ChainsPage from '~/pages/settings/chains.vue';
import { useWalletStore } from '~/stores/wallet';

describe('chains settings', () => {
  let wrapper: VueWrapper;
  let page: any;
  let walletStore: ReturnType<typeof useWalletStore>;

  beforeEach(async () => {
    walletStore = useWalletStore();
    walletStore.$reset();
    walletStore.$patch({ isSignedIn: true, thorAddress: 'thor1wallet', chainsToShow: ['THOR'] });
    vi.spyOn(walletStore, 'fetchSupportedAddresses').mockResolvedValue(undefined);
    vi.spyOn(walletStore, 'fetchAllBalances').mockResolvedValue(undefined);
    wrapper = await mountSuspended(defineComponent({ render: () => h(UApp, null, { default: () => h(UDashboardGroup, null, { default: () => h(ChainsPage) }) }) }));
    page = wrapper.findComponent(ChainsPage).vm;
  });
  afterEach(() => {
    wrapper.unmount();
    vi.restoreAllMocks();
    walletStore.$reset();
  });

  it('loads balances of a new chain', async () => {
    page.onChange('DOGE', true);
    await page.connectNewChains('seed');

    expect(walletStore.chainsToShow).toEqual(['THOR', 'DOGE']);
    expect(walletStore.fetchAllBalances).toHaveBeenCalledTimes(1);
  });

  it('changes the wallet only after the password is confirmed, also after the first save', async () => {
    await page.connectNewChains('seed');

    page.onChange('DOGE', true);
    await flushPromises();

    expect(walletStore.chainsToShow).toEqual(['THOR']);
  });
});
