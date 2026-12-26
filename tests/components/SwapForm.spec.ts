import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { defineComponent, h } from 'vue';
import { useNuxtApp } from '#imports';
import { UApp } from '#components';
import { assetFromStringEx, assetToString } from '@xchainjs/xchain-util';
import { capture, findEntry, replayNetwork } from '../helpers/replayNetwork';
import SwapForm from '~/components/SwapForm.vue';
import ConfirmKeystorePassword from '~/components/modals/ConfirmKeystorePassword.vue';
import { useSwapStore } from '~/stores/swap';
import { useWalletStore } from '~/stores/wallet';
import { thorClient } from '~/util/thorClient';

// Broadcasting is the only part of the swap which is not replayed from the recording: the transaction is never sent.
const doSwap = vi.hoisted(() => vi.fn());
vi.mock('@xchainjs/xchain-thorchain-amm', () => ({
  ThorchainAMM: class {
    doSwap = doSwap;
  }
}));

// public BIP39 test vector, never use it for real funds
const TEST_SEED = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const recordedQuote = findEntry('/thorchain/quote/swap').body;
// the form relies on providers (tooltips, toasts) which the app root sets up
const SwapFormInApp = defineComponent({ render: () => h(UApp, null, { default: () => h(SwapForm) }) });

describe('SwapForm with trade assets', () => {
  let network: ReturnType<typeof replayNetwork>;
  let wrapper: VueWrapper;
  let form: any;

  // labels are translated, the locale of the test runtime follows the environment
  function t(key: string): string {
    return useNuxtApp().$i18n.t(key);
  }

  function button(label: string) {
    return wrapper.findAll('button').find(element => element.text() === label);
  }

  async function estimate() {
    form.inputAsset = assetFromStringEx('BTC~BTC');
    form.outputAsset = assetFromStringEx('LTC~LTC');
    form.inputAmount = Number(capture.swap.amount);
    await flushPromises();
    await button(t('estimateSwap')).trigger('click');
    await vi.waitFor(() => expect(form.isCalculatingSwap).toBe(false));
    await flushPromises();
  }

  beforeEach(async () => {
    doSwap.mockReset();
    network = replayNetwork();
    const walletStore = useWalletStore();
    walletStore.$reset();
    useSwapStore().$reset();
    walletStore.$patch({ isSignedIn: true, thorAddress: capture.address });
    await walletStore.fetchChainBalance('THOR');
    wrapper = await mountSuspended(SwapFormInApp);
    form = wrapper.findComponent(SwapForm).vm;
  });
  afterEach(() => {
    wrapper.unmount();
    thorClient.purgeClient();
    network.restore();
  });

  it('sends swapped trade assets back to the trade account of the wallet', async () => {
    form.outputAsset = assetFromStringEx('LTC~LTC');
    await flushPromises();

    expect(form.destinationAddress).toBe(capture.address);
  });

  it('shows the estimate with no affiliate fee', async () => {
    await estimate();

    expect(form.canSwap).toBe(true);
    expect(form.estimateErrors).toEqual([]);
    expect(form.expectedOutput).toBe(Number(recordedQuote.expected_amount_out) / 1e8);
    expect(form.affiliateFee).toBe(0);
    expect(wrapper.text()).toContain(t('affiliateFee'));
    expect(wrapper.text()).toContain('0 LTC');
    expect(button(t('swap'))).toBeDefined();
  });

  it('shows why the swap can not be done', async () => {
    network.override('/thorchain/quote/swap', { error: 'trading is halted, can\'t process swap' });

    await estimate();

    expect(form.canSwap).toBe(false);
    expect(button(t('swap'))).toBeUndefined();
    expect(wrapper.text()).toContain('trading is halted');
  });

  it('swaps after the keystore password is confirmed', async () => {
    doSwap.mockResolvedValue({ hash: 'SWAPHASH', url: 'https://runescan.io/tx/SWAPHASH' });
    await estimate();

    wrapper.findComponent(ConfirmKeystorePassword).vm.$emit('confirm', TEST_SEED);
    await vi.waitFor(() => expect(form.isDoingSwap).toBe(false));
    await flushPromises();

    expect(doSwap).toHaveBeenCalledTimes(1);
    const [swap] = doSwap.mock.calls[0];
    expect(assetToString(swap.fromAsset)).toBe('BTC~BTC');
    expect(assetToString(swap.destinationAsset)).toBe('LTC~LTC');
    expect(swap.amount.baseAmount.amount().toString()).toBe('1000000');
    expect(swap.destinationAddress).toBe(capture.address);
    // current configuration: the swap is sent without an affiliate
    expect(swap).not.toHaveProperty('affiliateAddress');
    expect(swap).not.toHaveProperty('affiliateBps');
    // the quote is refreshed right before the swap
    expect(network.callsTo('/thorchain/quote/swap')).toHaveLength(2);
    expect(form.isDoingSwap).toBe(false);
    expect(useSwapStore().sentSwap).toMatchObject({
      hash: 'SWAPHASH', amount: capture.swap.amount, expectedOutput: String(form.expectedOutput), destinationAddress: capture.address, durationSeconds: recordedQuote.total_swap_seconds
    });
    await expect(thorClient.getAddressAsync()).rejects.toThrow(); // the seed is not kept
  });

  it('reports a failed swap and allows to estimate again', async () => {
    doSwap.mockRejectedValue(new Error('insufficient funds'));
    await estimate();

    wrapper.findComponent(ConfirmKeystorePassword).vm.$emit('confirm', TEST_SEED);
    await vi.waitFor(() => expect(form.estimateErrors).toContain('insufficient funds'));
    await flushPromises();

    expect(useSwapStore().sentSwap).toBeNull();
    expect(form.isDoingSwap).toBe(false);
    expect(wrapper.text()).toContain('insufficient funds');
    expect(button(t('estimateSwap'))).toBeDefined();
  });
});
