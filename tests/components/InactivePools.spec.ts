import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import { type Component, defineComponent, h } from 'vue';
import { useNuxtApp } from '#imports';
import { UApp, USelectMenu } from '#components';
import { type AnyAsset, assetFromStringEx, assetToString, baseAmount } from '@xchainjs/xchain-util';
import { decryptFromKeystore } from '@xchainjs/xchain-crypto';
import { replayNetwork, securedAssetsCapture as capture } from '../helpers/replayNetwork';
import { thorchainCache } from '~/api/thorchainMidgard';
import AssetTypeInfoButton from '~/components/AssetTypeInfoButton.vue';
import KeystoreInput from '~/components/KeystoreInput.vue';
import LoginForm from '~/components/LoginForm.vue';
import SendForm from '~/components/SendForm.vue';
import SwapForm from '~/components/SwapForm.vue';
import { usePoolsStore } from '~/stores/pools';
import { useWalletStore } from '~/stores/wallet';

mockNuxtImport('navigateTo', () => vi.fn());
vi.mock('@xchainjs/xchain-crypto', async original => ({ ...await original<object>(), decryptFromKeystore: vi.fn() }));

const LINK = 'LINK-0X514910771AF9CA656AF840DFF83E8264ECF986CA';

describe('assets with an inactive pool', () => {
  let network: ReturnType<typeof replayNetwork>;
  let wrapper: VueWrapper;
  const poolsStore = () => usePoolsStore();
  const isInactive = (asset: string) => poolsStore().isPoolInactive(assetFromStringEx(asset));

  function t(key: string, params = {}): string {
    return useNuxtApp().$i18n.t(key, params);
  }

  async function mountForm(component: Component, props = {}): Promise<any> {
    wrapper = await mountSuspended(defineComponent({ render: () => h(UApp, null, { default: () => h(component, props) }) }));
    return wrapper.findComponent(component).vm;
  }

  /** Names of assets which can not be chosen from the given asset field. */
  function disabledAssets(field: number): string[] {
    const items = wrapper.findAllComponents(USelectMenu as any).filter(menu => menu.props('items')?.[0]?.asset)[field].props('items') as { asset: AnyAsset, disabled: boolean }[];
    return items.filter(item => item.disabled).map(item => `${item.asset.chain} ${item.asset.ticker} ${item.asset.type}`);
  }

  beforeEach(() => {
    network = replayNetwork({ capture });
    // the library keeps pools for a few seconds, which is longer than a test
    (thorchainCache as any).poolCache.cacheTimestamp = undefined;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    poolsStore().$reset();
    useWalletStore().$reset();
    useWalletStore().$patch({
      isSignedIn: true,
      thorAddress: capture.address,
      thorBalances: ['THOR.RUNE', `ETH~${LINK}`, `ETH-${LINK}`, 'BTC~BTC'].map(asset => ({ asset: assetFromStringEx(asset) as any, amount: baseAmount(500_000_000, 8) }))
    });
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.restoreAllMocks();
    poolsStore().$reset();
    useWalletStore().$reset();
    network.restore();
  });

  it('are recognized for every type of the asset', async () => {
    expect(isInactive(`ETH~${LINK}`)).toBe(false); // not known yet

    await poolsStore().fetchInactivePools();

    for (const asset of [`ETH.${LINK}`, `ETH~${LINK}`, `ETH-${LINK}`, `ETH/${LINK}`, `ETH~${LINK.toLowerCase()}`]) {
      expect(isInactive(asset), asset).toBe(true);
    }
    for (const asset of ['THOR.RUNE', 'BTC.BTC', 'BTC~BTC', 'BTC-BTC', 'SOL-SOL']) {
      expect(isInactive(asset), asset).toBe(false);
    }
    expect(poolsStore().isPoolInactive(undefined)).toBe(false);
  });

  it('are not blocked when pools can not be fetched', async () => {
    network.override('/thorchain/pools', { error: 'not found' }, 404);

    await poolsStore().fetchInactivePools();

    expect(poolsStore().inactivePools).toEqual([]);
  });

  it.each([
    ['saved keystore', LoginForm, (form: any) => form.login({ data: { password: 'test' } })],
    ['keystore file', KeystoreInput, async (form: any) => {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:keystore'); // files of the DOM environment are not accepted by Node
      form.keystoreFile = new File(['{}'], 'keystore.json', { type: 'application/json' });
      await form.decryptKeystore({ data: { password: 'test' } });
    }]
  ])('are fetched once when the wallet is opened with a %s', async (_name, component, login) => {
    vi.mocked(decryptFromKeystore).mockResolvedValue('test seed');
    const walletStore = useWalletStore();
    for (const action of ['fetchSupportedAddresses', 'getAffiliateFeeDiscount', 'purgeAllClients', 'fetchAllBalances'] as const) {
      vi.spyOn(walletStore, action).mockResolvedValue(undefined);
    }
    const form = await mountForm(component);
    expect(network.callsTo('/thorchain/pools')).toHaveLength(0);

    await login(form);
    await vi.waitFor(() => expect(isInactive(`ETH~${LINK}`)).toBe(true));
    wrapper.unmount();
    await mountForm(SwapForm);
    await flushPromises();

    expect(network.callsTo('/thorchain/pools')).toHaveLength(1);
  });

  it('can not be chosen in both fields of the swap, but can be sent', async () => {
    await poolsStore().fetchInactivePools();

    const swapForm = await mountForm(SwapForm);
    expect(disabledAssets(0)).toEqual(['ETH LINK 3', 'ETH LINK 4']);
    expect(disabledAssets(1)).toEqual(['AVAX SOL 3', 'ETH LINK 3', 'ETH DPI 3', 'ETH FOX 3']);
    swapForm.inputAsset = assetFromStringEx('BTC~BTC');
    await flushPromises();
    expect(disabledAssets(1)).toEqual(['AVAX SOL 3', 'ETH LINK 3', 'ETH DPI 3', 'ETH FOX 3']);
    wrapper.unmount();

    await mountForm(SendForm);
    expect(disabledAssets(0)).toEqual([]);
  });

  it('are greyed out in the list with the reason', async () => {
    await poolsStore().fetchInactivePools();
    await mountForm(SwapForm);

    const menu = wrapper.findAllComponents(USelectMenu as any).filter(select => select.props('items')?.[0]?.asset)[0];
    await menu.find('button').trigger('click');
    await expect.poll(() => document.querySelectorAll('[role=option]').length).toBe(4);

    const options = [...document.querySelectorAll('[role=option]')];
    const greyedOut = options.filter(option => option.hasAttribute('data-disabled'));
    expect(greyedOut).toHaveLength(2);
    expect(options.filter(option => option.textContent.includes(t('inactivePool.short')))).toEqual(greyedOut);
  });

  it('opened from the wallet panel are explained and can not be estimated', async () => {
    const form = await mountForm(SwapForm);
    form.inputAsset = assetFromStringEx(`ETH~${LINK}`);
    form.outputAsset = assetFromStringEx('THOR.RUNE');
    form.inputAmount = 1;
    await flushPromises();
    const estimateButton = () => wrapper.findAll('button').find(button => button.text() === t('estimateSwap'));
    expect(estimateButton().attributes('disabled')).toBeUndefined();

    await poolsStore().fetchInactivePools();
    await flushPromises();

    expect(wrapper.text()).toContain(t('inactivePool.title', { ticker: 'LINK' }));
    expect(estimateButton().attributes('disabled')).toBeDefined();

    form.inputAsset = assetFromStringEx('BTC~BTC');
    form.inputAmount = 1;
    await flushPromises();
    expect(wrapper.text()).not.toContain(t('inactivePool.title', { ticker: 'LINK' }));
    expect(estimateButton().attributes('disabled')).toBeUndefined();
    expect(assetToString(form.outputAsset)).toBe('THOR.RUNE');
  });

  it('are explained also in the dialog about asset types', async () => {
    await poolsStore().fetchInactivePools();
    await mountForm(AssetTypeInfoButton, { asset: assetFromStringEx(`ETH~${LINK}`) });

    await wrapper.find('button[aria-haspopup=dialog]').trigger('click');
    await expect.poll(() => document.querySelector('[role=dialog]')?.textContent).toContain(t('inactivePool.title', { ticker: 'LINK' }));
  });
});
