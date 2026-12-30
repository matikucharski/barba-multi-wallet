import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { defineComponent, h } from 'vue';
import { useNuxtApp } from '#imports';
import { UApp } from '#components';
import { assetFromStringEx, assetToString } from '@xchainjs/xchain-util';
import { capture, replayNetwork } from '../helpers/replayNetwork';
import { createQuote, recordedQuote, swapCapture, withLongMemo } from '../helpers/swapQuote';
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

  const find = (name: string) => wrapper.find(`[data-test="${name}"]`);

  async function clickEstimate() {
    await button(t('estimateSwap')).trigger('click');
    await vi.waitFor(() => expect(form.isCalculatingSwap).toBe(false));
    await flushPromises();
  }

  async function confirmSwap() {
    wrapper.findComponent(ConfirmKeystorePassword).vm.$emit('confirm', TEST_SEED);
    await flushPromises();
    await vi.waitFor(() => expect(form.isDoingSwap).toBe(false));
    await flushPromises();
  }

  async function estimate() {
    form.inputAsset = assetFromStringEx('BTC~BTC');
    form.outputAsset = assetFromStringEx('LTC~LTC');
    form.inputAmount = Number(capture.swap.amount);
    await flushPromises();
    await clickEstimate();
  }

  beforeEach(async () => {
    doSwap.mockReset();
    network = replayNetwork({ capture: swapCapture });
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

    expect(form.isEstimationValid).toBe(true);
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

    expect(form.isEstimationValid).toBe(false);
    expect(button(t('swap'))).toBeUndefined();
    expect(wrapper.text()).toContain('trading is halted');
  });

  it('swaps after the keystore password is confirmed', async () => {
    doSwap.mockResolvedValue({ hash: 'SWAPHASH', url: 'https://runescan.io/tx/SWAPHASH' });
    await estimate();

    await confirmSwap();

    expect(doSwap).toHaveBeenCalledTimes(1);
    const [swap] = doSwap.mock.calls[0];
    expect(assetToString(swap.fromAsset)).toBe('BTC~BTC');
    expect(assetToString(swap.destinationAsset)).toBe('LTC~LTC');
    expect(swap.amount.baseAmount.amount().toString()).toBe('1000000');
    expect(swap.destinationAddress).toBe(capture.address);
    // current configuration: the swap is sent without an affiliate
    expect(swap).not.toHaveProperty('affiliateAddress');
    expect(swap).not.toHaveProperty('affiliateBps');
    // the limit is only in the accepted memo
    expect(swap).not.toHaveProperty('liquidityToleranceBps');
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

  it('sends nothing and can be used again when the form is changed while the password is checked', async () => {
    await estimate();
    form.isDoingSwap = true; // the modal does it before it decrypts the keystore, and can be closed then
    form.inputAmount = 0.02;
    await flushPromises();

    await confirmSwap();

    expect(doSwap).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain(t('priceLimit.changed'));
    expect(button(t('estimateSwap')).attributes('disabled')).toBeUndefined();
  });

  it('removes the prefix of a BCH address, because a colon separates parts of the memo', async () => {
    form.inputAsset = assetFromStringEx('BTC~BTC');
    form.outputAsset = assetFromStringEx('LTC~LTC');
    form.inputAmount = Number(capture.swap.amount);
    await flushPromises();
    form.destinationAddress = `bitcoincash:${capture.address}`;
    await flushPromises();

    await clickEstimate();

    expect(form.isEstimationValid).toBe(true);
    expect(new URL(network.callsTo('/thorchain/quote/swap')[0].url).searchParams.get('destination')).toBe(capture.address);
  });

  it('shows once why the swap is not possible any more', async () => {
    await estimate();
    network.override('/thorchain/quote/swap', { error: 'trading is halted, can\'t process swap' });

    await confirmSwap();

    expect(doSwap).not.toHaveBeenCalled();
    expect(form.estimateErrors).toHaveLength(1);
    expect(form.estimateErrors[0]).toContain('trading is halted');
  });

  describe('price limit', () => {
    it('shows the expected and the lowest amount', async () => {
      await estimate();

      expect(find('expected-output').text()).toContain('≈ 10.79272148 LTC');
      expect(find('min-output').text()).toContain('10.46893983 LTC');
      expect(find('min-output').text()).toContain(t('swapSummary.atLeastHint'));
    });

    it('can be changed, which requires a new estimate', async () => {
      await estimate();

      await button('1%').trigger('click');
      expect(find('summary').exists()).toBe(false);
      expect(button(t('swap'))).toBeUndefined();
      expect(button('1%').attributes('aria-pressed')).toBe('true');
      expect(button('3%').attributes('aria-pressed')).toBe('false');

      await clickEstimate();
      expect(find('min-output').text()).toContain('10.68479426 LTC');
    });

    it.each(['0', '21', ''])('can not be "%s"', async (value) => {
      await estimate();

      await find('price-limit').find('input').setValue(value);

      expect(wrapper.text()).toContain('0.1 – 20 %');
      expect(button(t('estimateSwap')).attributes('disabled')).toBeDefined();
    });

    it('explains that a streaming swap can be refunded partly', async () => {
      form.isStreamingSwap = true;
      await estimate();

      expect(find('min-output').text()).toContain(t('swapSummary.atLeastInPartsHint'));
    });

    it('accepts only a quote with the limit', async () => {
      network.override('/thorchain/quote/swap', { ...recordedQuote, memo: createQuote().memo.split(':').slice(0, 3).join(':') });
      await estimate();

      expect(form.isEstimationValid).toBe(false);
      expect(document.body.textContent).toContain(t('priceLimit.missing'));
    });

    it('requires a new estimate after the address is changed, because it is a part of the accepted memo', async () => {
      await estimate();

      form.destinationAddress = 'thor1other';
      await flushPromises();

      expect(form.quote).toBeNull();
      expect(button(t('swap'))).toBeUndefined();
    });

    it('ignores a quote for values which were changed in the meantime', async () => {
      await estimate();
      form.priceLimitPercent = 1;
      await flushPromises();
      await button(t('estimateSwap')).trigger('click');
      expect(form.isCalculatingSwap).toBe(true);

      form.priceLimitPercent = 3;
      await vi.waitFor(() => expect(form.isCalculatingSwap).toBe(false));
      await flushPromises();

      expect(form.quote).toBeNull();
      expect(button(t('swap'))).toBeUndefined();
    });

    it('stays the same when the price drops a bit before the password is confirmed', async () => {
      doSwap.mockResolvedValue({ hash: 'SWAPHASH' });
      await estimate();

      network.override('/thorchain/quote/swap', createQuote({ expectedOutput: 1_060_000_000 }));
      await confirmSwap();

      expect(doSwap.mock.contexts[0]).toMatchObject({ quotedMemo: createQuote().memo });
      expect(useSwapStore().sentSwap).toMatchObject({ hash: 'SWAPHASH', expectedOutput: '10.6' });
    });

    it('is written shorter when THORNode can not place it in the memo of a UTXO chain', async () => {
      const destination = 'ltc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqpj6zg2';
      network.restore();
      network = replayNetwork({ capture: withLongMemo(swapCapture, { from: 'BTC.BTC', to: 'LTC.LTC', destination }) });
      doSwap.mockResolvedValue({ hash: 'SWAPHASH' });
      form.inputAsset = assetFromStringEx('BTC.BTC');
      form.outputAsset = assetFromStringEx('LTC.LTC');
      form.inputAmount = Number(capture.swap.amount);
      await flushPromises();
      form.destinationAddress = destination;
      await flushPromises();

      await clickEstimate();
      expect(find('expected-output').text()).toContain('≈ 10.79272148 LTC');
      expect(find('min-output').text()).toContain('10.4689 LTC');

      await confirmSwap();
      const [{ quotedMemo }] = doSwap.mock.contexts as { quotedMemo: string }[];
      expect(quotedMemo).toBe(`=:l:${destination}:104689e4/0/5`);
      expect(quotedMemo.length).toBeLessThanOrEqual(80);
      expect(useSwapStore().sentSwap).toMatchObject({ hash: 'SWAPHASH', destinationAddress: destination });
    });

    it('requires a new estimate after the quote has expired, because its limit is counted from an old price', async () => {
      await estimate();
      vi.useFakeTimers({ toFake: ['Date'], now: form.quote.expiresAt });

      await confirmSwap();
      vi.useRealTimers();

      expect(doSwap).not.toHaveBeenCalled();
      expect(wrapper.text()).toContain(t('memoless.errors.quoteExpired'));
    });

    it('stops the swap when the price drops below it before the password is confirmed', async () => {
      await estimate();

      network.override('/thorchain/quote/swap', createQuote({ expectedOutput: 1_040_000_000 }));
      await confirmSwap();

      expect(doSwap).not.toHaveBeenCalled();
      expect(useSwapStore().sentSwap).toBeNull();
      expect(wrapper.text()).toContain(t('priceLimit.exceeded'));
      expect(button(t('estimateSwap'))).toBeDefined();
    });
  });
});
