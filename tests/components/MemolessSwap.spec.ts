import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { type Component, defineComponent, h } from 'vue';
import { useNuxtApp } from '#imports';
import { UApp, UDashboardGroup } from '#components';
import { baseAmount } from '@xchainjs/xchain-util';
import {
  createSwap, DEPOSIT_HASH, EVM_ADDRESS, memolessCapture, mimir, quoteParams, recordedAt, recordedQuote, referenceCheck, registeredCapture, registration, REGISTRATION_HASH,
  txStatus, vaultOf
} from '../helpers/memoless';
import { replayNetwork } from '../helpers/replayNetwork';
import MemolessDeposit from '~/components/MemolessDeposit.vue';
import MemolessSwapForm from '~/components/MemolessSwapForm.vue';
import ConfirmKeystorePassword from '~/components/modals/ConfirmKeystorePassword.vue';
import MemolessPage from '~/pages/memoless.vue';
import { useMemolessStore } from '~/stores/memoless';
import { useThorchainStatusStore } from '~/stores/thorchainStatus';
import { useWalletStore } from '~/stores/wallet';
import { AssetRuneNative, thorClient } from '~/util/thorClient';

// a camera is not available in tests, the last scanner is used to pretend that it found a code
const scanner = vi.hoisted(() => ({ onDecode: null as (result: { data: string }) => void, isStopped: false }));
vi.mock('qr-scanner', () => ({
  default: class {
    static listCameras = async () => [{ id: 'back', label: 'Back camera' }];
    constructor(_video: HTMLVideoElement, onDecode: typeof scanner.onDecode) {
      Object.assign(scanner, { onDecode, isStopped: false });
    }

    start = async () => {};
    stop = () => {
      scanner.isStopped = true;
    };

    destroy = () => {};
  }
}));

const OTHER_ADDRESS = '0x000000000000000000000000000000000000dEaD';
const TEST_SEED = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

describe('memoless swap screens', () => {
  let network: ReturnType<typeof replayNetwork>;
  let wrapper: VueWrapper;
  let walletStore: ReturnType<typeof useWalletStore>;
  let memolessStore: ReturnType<typeof useMemolessStore>;

  const t = (key: string, params = {}) => useNuxtApp().$i18n.t(key, params);
  const find = (name: string) => wrapper.find(`[data-test="${name}"]`);

  async function mount(component: Component, props: () => object = () => ({})): Promise<any> {
    wrapper = await mountSuspended(defineComponent({ render: () => h(UApp, null, { default: () => h(component, props()) }) }));
    await flushPromises();
    return wrapper.findComponent(component);
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: recordedAt });
    network = replayNetwork({ capture: registeredCapture });
    walletStore = useWalletStore();
    memolessStore = useMemolessStore();
    walletStore.$reset();
    memolessStore.$reset();
    walletStore.$patch({
      isSignedIn: true,
      chainsToShow: ['THOR'],
      thorAddress: memolessCapture.address,
      thorBalances: [{ asset: AssetRuneNative, amount: baseAmount(100_000_000, 8) }]
    });
  });
  afterEach(() => {
    wrapper.unmount();
    useThorchainStatusStore().$reset();
    vi.restoreAllMocks();
    vi.useRealTimers();
    walletStore.$reset();
    memolessStore.$reset();
    network.restore();
  });

  describe('form', () => {
    async function fillForm() {
      const form = await mount(MemolessSwapForm);
      form.vm.fromAsset = quoteParams.fromAsset;
      form.vm.toAsset = quoteParams.toAsset;
      await flushPromises();
      await find('amount').setValue('10');
      await find('destination').setValue(EVM_ADDRESS);
      await find('refund').setValue(EVM_ADDRESS);
      return form;
    }
    async function getQuote() {
      await find('quote').trigger('click');
      await vi.waitFor(() => expect(wrapper.findComponent(MemolessSwapForm).vm).toMatchObject({ isQuoting: false }));
      await flushPromises();
    }

    it('registers the swap paid from this wallet', async () => {
      const deposit = vi.spyOn(thorClient, 'deposit').mockResolvedValue(REGISTRATION_HASH);
      const form = await fillForm();
      await getQuote();
      expect(find('summary').text()).toContain('10 – 10.001 AVAX');
      expect(find('expected-output').text()).toContain('≈ 0.03813619 ETH');
      expect(find('min-output').text()).toContain('0.0369921 ETH');
      expect(find('min-output').text()).toContain(t('swapSummary.atLeastHint'));
      expect(find('expected-output').text()).toContain(t('memoless.network', { network: 'Ethereum' }));

      wrapper.findComponent(ConfirmKeystorePassword).vm.$emit('confirm', TEST_SEED);
      await vi.waitFor(() => expect(form.emitted('registered')).toEqual([[REGISTRATION_HASH]]));

      expect(deposit.mock.calls[0][0].memo).toBe(`REFERENCE:AVAX.AVAX:${recordedQuote.memo}`);
      expect(memolessStore.swaps).toEqual([expect.objectContaining({ registrationHash: REGISTRATION_HASH, status: 'registering' })]);
    });

    it('keeps a registration which is already paid when the form is changed in the meantime', async () => {
      const form = await fillForm();
      await getQuote();
      vi.spyOn(thorClient, 'deposit').mockImplementation(async () => {
        form.vm.priceLimitPercent = 1; // the modal can be closed before the transaction is sent
        await flushPromises();
        return REGISTRATION_HASH;
      });

      wrapper.findComponent(ConfirmKeystorePassword).vm.$emit('confirm', TEST_SEED);
      await vi.waitFor(() => expect(form.vm.isRegistering).toBe(false));

      expect(form.emitted('registered')).toEqual([[REGISTRATION_HASH]]);
      expect(memolessStore.swaps).toEqual([expect.objectContaining({ registrationHash: REGISTRATION_HASH })]);
    });

    it('registers nothing when the form is changed while the password is checked', async () => {
      const deposit = vi.spyOn(thorClient, 'deposit').mockResolvedValue(REGISTRATION_HASH);
      const form = await fillForm();
      await getQuote();
      form.vm.priceLimitPercent = 1;
      await flushPromises();

      wrapper.findComponent(ConfirmKeystorePassword).vm.$emit('confirm', TEST_SEED);
      await vi.waitFor(() => expect(form.vm.error).toBe(t('priceLimit.changed')));
      await vi.waitFor(() => expect(form.vm.isRegistering).toBe(false));

      expect(deposit).not.toHaveBeenCalled();
    });

    // the buttons are placed in the fields, next to the inputs
    const scanButton = (field: string) => find(field).element.parentElement.querySelector('button');

    it.each([
      ['destination', 'destinationAddress', 'ethereum:0x9858EfFD232B4033E47d90003D41EC34EcaEda94@1', EVM_ADDRESS],
      ['refund', 'refundAddress', EVM_ADDRESS, EVM_ADDRESS]
    ])('scans the %s address with a camera', async (field, model, code, address) => {
      const form = await fillForm();
      const otherModel = model === 'refundAddress' ? 'destinationAddress' : 'refundAddress';
      Object.assign(form.vm, { [model]: '', [otherModel]: 'other' });
      await flushPromises();
      scanner.onDecode = null;

      scanButton(field).click();
      await vi.waitFor(() => expect(scanner.onDecode).not.toBeNull());
      expect(document.querySelector('[role=dialog]').textContent).toContain(t('scanQr'));
      scanner.onDecode({ data: code });
      await flushPromises();

      expect(form.vm[model]).toBe(address);
      expect(form.vm[otherModel]).toBe('other');
      expect(scanner.isStopped).toBe(true);
      await vi.waitFor(() => expect(document.querySelector('[role=dialog]')).toBeNull());
    });

    it('scans an address only after its coin is chosen', async () => {
      const form = await mount(MemolessSwapForm);
      expect(scanButton('destination').disabled).toBe(true);
      expect(scanButton('refund').disabled).toBe(true);

      form.vm.fromAsset = quoteParams.fromAsset;
      await flushPromises();

      expect(scanButton('destination').disabled).toBe(true);
      expect(scanButton('refund').disabled).toBe(false);
    });

    it('requires a new quote after any change', async () => {
      await fillForm();
      await getQuote();
      expect(find('register').exists()).toBe(true);

      await find('amount').setValue('11');

      expect(find('register').exists()).toBe(false);
      expect(find('quote').exists()).toBe(true);
    });

    it('has the same choice of the price limit as a swap from this wallet', async () => {
      const form = await fillForm();
      await getQuote();
      const preset = (label: string) => find('price-limit').findAll('button').find(element => element.text() === label);
      expect(preset('3%').attributes('aria-pressed')).toBe('true');

      await preset('1%').trigger('click');
      expect(form.vm.params.toleranceBps).toBe(100);
      expect(find('register').exists()).toBe(false);

      await find('price-limit').find('input').setValue('21');
      expect(find('quote').attributes('disabled')).toBeDefined();
    });

    it('ignores a quote for an address which was changed in the meantime', async () => {
      const form = await fillForm();
      await find('quote').trigger('click');
      expect(form.vm.isQuoting).toBe(true);

      await find('destination').setValue(OTHER_ADDRESS);
      await vi.waitFor(() => expect(form.vm.isQuoting).toBe(false));
      await flushPromises();

      expect(form.vm.quote).toBeNull();
      expect(find('register').exists()).toBe(false);
      expect(find('quote').attributes('disabled')).toBeUndefined();
    });

    it('clears an address when its chain is changed', async () => {
      const form = await fillForm();

      form.vm.toAsset = AssetRuneNative;
      await flushPromises();

      expect(form.vm.destinationAddress).toBe(memolessCapture.address);
      form.vm.toAsset = quoteParams.toAsset;
      await flushPromises();
      expect(form.vm.destinationAddress).toBe('');
    });

    it('treats a comma as a decimal separator', async () => {
      const form = await fillForm();

      await find('amount').setValue('0,5');

      expect(form.vm.amount).toBe('0.5');
    });

    it('can not be continued without RUNE for the registration', async () => {
      walletStore.$patch({ thorBalances: [{ asset: AssetRuneNative, amount: baseAmount(3_999_999, 8) }] });
      await fillForm();
      await getQuote();

      expect(wrapper.text()).toContain(t('memoless.runeMissing', { cost: '0.04' }));
      expect(find('register').attributes('disabled')).toBeDefined();
    });

    it.each([
      ['THORChain has stopped', { isStalled: true }],
      ['new swaps are paused', { status: { network: ['swap', 'memoless'], chains: [], assets: [] } }],
      ['swaps of the chain are paused', { status: { network: [], chains: [{ chain: 'ETH', paused: ['swap'] }], assets: [] } }],
      ['the payout would wait', { status: { network: [], chains: [{ chain: 'ETH', paused: ['payout'] }], assets: [] } }]
    ])('can not be registered with an earlier quote when %s', async (_name, state) => {
      await fillForm();
      await getQuote();
      expect(find('register').attributes('disabled')).toBeUndefined();

      useThorchainStatusStore().$patch(state as any);
      await flushPromises();
      expect(find('register').attributes('disabled')).toBeDefined();

      useThorchainStatusStore().$reset(); // THORChain has resumed it
      await flushPromises();
      expect(find('register').attributes('disabled')).toBeUndefined();
    });

    it('shows a translated error', async () => {
      network.override('/thorchain/mimir', { ...mimir, HALTMEMOLESS: 1 });
      await fillForm();
      await getQuote();

      expect(find('error').text()).toContain(t('memoless.errors.halted'));
      expect(find('register').exists()).toBe(false);
    });
  });

  it('updates unfinished swaps on the list without opening them', async () => {
    network.override(`/memo/${REGISTRATION_HASH}`, { ...registration, used_by_txs: [DEPOSIT_HASH] });
    memolessStore.$patch({ swaps: [createSwap(), createSwap({ registrationHash: 'expired', status: 'expired' })] });

    await mount(defineComponent({ render: () => h(UDashboardGroup, null, { default: () => h(MemolessPage) }) }));

    await vi.waitFor(() => expect(memolessStore.swaps.map(swap => swap.status)).toEqual(['done', 'expired']));
    await flushPromises();
    expect(wrapper.text()).toContain(t('memoless.status.done'));
    expect(wrapper.text()).toContain(t('memoless.status.expired'));
  });

  it('explains how it works', async () => {
    await mount(defineComponent({ render: () => h(UDashboardGroup, null, { default: () => h(MemolessPage) }) }));

    await find('memoless-info').trigger('click');
    await vi.waitFor(() => expect(document.querySelector('[role=dialog]')).not.toBeNull());

    const dialog = document.querySelector('[role=dialog]');
    expect(dialog.textContent).toContain(t('memoless.info.title'));
    expect([...dialog.querySelectorAll('ol li')].map(step => step.querySelector('p').textContent.trim())).toEqual(
      ['note', 'number', 'send', 'swap'].map((step, index) => `${index + 1}. ${t(`memoless.info.steps.${step}.title`)}`)
    );
    expect(dialog.querySelector('[data-test=memoless-example] b').textContent).toBe('20002');
    expect(dialog.querySelectorAll('dt')).toHaveLength(8);
    expect(dialog.textContent).not.toContain('memoless.info'); // a missing translation
  });

  describe('deposit', () => {
    async function mountDeposit(swap = createSwap()) {
      memolessStore.$patch({ swaps: [swap] });
      await mount(MemolessDeposit, () => ({ swap: memolessStore.swaps[0] }));
    }

    it('shows the exact amount, the vault address and all warnings', async () => {
      await mountDeposit();
      await vi.waitFor(() => expect(find('deposit').exists()).toBe(true));

      expect(find('deposit-amount').text()).toBe('10.00020002 AVAX');
      expect(find('deposit-amount').find('b').text()).toBe('20002');
      expect(find('deposit-address').text()).toBe(vaultOf('AVAX'));
      expect(wrapper.text()).toContain('Avalanche C-Chain');
      for (const warning of ['exactAmount', 'noExchange', 'noContract', 'once']) {
        expect(wrapper.text()).toContain(t(`memoless.warnings.${warning}`));
      }
    });

    describe('QR code', () => {
      const content = () => find('qr-code').attributes('alt');
      const types = () => wrapper.findAll('[data-test="qr-types"] [role="tab"]').map(tab => tab.text());

      async function selectType(type: string) {
        await wrapper.findAll('[data-test="qr-types"] [role="tab"]').find(tab => tab.text() === t(`memoless.qr.types.${type}`)).trigger('mousedown', { button: 0 });
      }

      async function mountDepositOf(fromAsset: string, amount = '100000000') {
        await mountDeposit(createSwap({ fromAsset, amount }));
        await vi.waitFor(() => expect(find('deposit').exists()).toBe(true));
      }

      it('contains only the address until the user changes it', async () => {
        await mountDepositOf('AVAX.AVAX', '1000000000');
        const addressImage = find('qr-code').attributes('src');

        expect(content()).toBe(vaultOf('AVAX'));
        expect(find('qr-hint').text()).toBe(t('memoless.qr.hints.address'));
        expect(types()).toEqual([t('memoless.qr.types.address'), t('memoless.qr.types.metamask')]);

        await selectType('metamask');

        expect(content()).toBe(`https://link.metamask.io/send/${vaultOf('AVAX')}@43114?value=10000200020000000000`);
        expect(find('qr-code').attributes('src')).not.toBe(addressImage);
        expect(find('metamask').text()).toContain('10.00020002 AVAX');
        expect(find('metamask').text()).toContain(t('memoless.metaMask.networkHint', { network: 'Avalanche C-Chain' }));
      });

      it('can contain the amount', async () => {
        await mountDepositOf('BTC.BTC');

        expect(types()).toEqual([t('memoless.qr.types.address'), t('memoless.qr.types.payment')]);

        await selectType('payment');

        expect(content()).toBe(`bitcoin:${vaultOf('BTC')}?amount=1.00020002`);
        expect(find('qr-hint').text()).toBe(t('memoless.qr.hints.payment', { amount: '1.00020002 BTC' }));
        expect(find('metamask').exists()).toBe(false);
      });

      it('keeps the choice of the user when the details are checked again', async () => {
        await mountDepositOf('ETH.ETH');
        await selectType('payment');
        const checksBefore = network.callsTo('/memo/check/').length;

        vi.advanceTimersByTime(10_000);
        await vi.waitFor(() => expect(network.callsTo('/memo/check/').length).toBeGreaterThan(checksBefore));
        await flushPromises();

        expect(content()).toBe(`ethereum:${vaultOf('ETH')}@1?value=1000200020000000000`);
      });

      it('has no options when only the address is possible', async () => {
        await mountDepositOf('XRP.XRP');

        expect(content()).toBe(vaultOf('XRP'));
        expect(find('qr-types').exists()).toBe(false);
      });
    });

    it('opens the transfer in MetaMask', async () => {
      await mountDeposit();
      await vi.waitFor(() => expect(find('deposit').exists()).toBe(true));

      expect(find('open-metamask').attributes('href')).toBe(`https://link.metamask.io/send/${vaultOf('AVAX')}@43114?value=10000200020000000000`);
      expect(find('open-metamask').text()).toBe(t('memoless.metaMask.open'));
    });

    it('does not offer MetaMask for an amount which it can not read', async () => {
      await mountDeposit(createSwap({ amount: '100000000000' }));
      await vi.waitFor(() => expect(find('deposit').exists()).toBe(true));

      expect(find('deposit-amount').text()).toBe('1000.00020002 AVAX');
      expect(find('metamask').exists()).toBe(false);
      expect(find('qr-types').exists()).toBe(false);
    });

    it('notes that deposits are stopped when THORChain does not make blocks, but still shows the details', async () => {
      const statusStore = useThorchainStatusStore();
      statusStore.$patch({ isStalled: true, updatedAt: Date.now() });
      await mountDeposit();
      await vi.waitFor(() => expect(find('deposit').exists()).toBe(true));

      expect(find('deposit-stopped').text()).toContain(t('memoless.depositStopped.title'));
      expect(find('deposit-stopped').text()).toContain(t('memoless.depositStopped.description'));
      expect(find('deposit-address').text()).toBe(vaultOf('AVAX'));
      expect(find('deposit-amount').text()).toBe('10.00020002 AVAX');
      expect(find('qr-code').exists()).toBe(true);

      statusStore.isStalled = false; // THORChain has started again
      await flushPromises();
      expect(find('deposit-stopped').exists()).toBe(false);
      expect(find('deposit-address').exists()).toBe(true);
    });

    it('checks the status of THORChain while it is open, but only when it is old', async () => {
      const statusStore = useThorchainStatusStore();
      await mountDeposit();
      await vi.waitFor(() => expect(find('deposit').exists()).toBe(true));
      const checkedAt = statusStore.updatedAt;
      expect(checkedAt).toBeGreaterThan(0);

      vi.advanceTimersByTime(10_000);
      await flushPromises();
      expect(statusStore.updatedAt).toBe(checkedAt);

      vi.setSystemTime(checkedAt + 5 * 60 * 1000);
      vi.advanceTimersByTime(10_000);
      await vi.waitFor(() => expect(statusStore.updatedAt).toBeGreaterThan(checkedAt));
    });

    it('never shows where to send when THORChain does not confirm the swap', async () => {
      network.override('/memo/check/', { ...referenceCheck, available: true, memo: '' });
      await mountDeposit();
      await vi.waitFor(() => expect(find('deposit-error').exists()).toBe(true));

      expect(find('deposit-error').text()).toContain(t('memoless.errors.notConfirmed'));
      expect(wrapper.text()).not.toContain(vaultOf('AVAX'));
    });

    it.each([
      ['memoless swaps are halted', 'HALTMEMOLESS', 'halted', {}],
      ['payouts are paused', 'HALTSIGNINGETH', 'payoutsPaused', { details: 'ETH' }],
      ['new swaps are paused', 'HALTNEWSWAPS', 'halted', {}]
    ])('hides the details when %s in the meantime', async (_name, key, error, params) => {
      await mountDeposit();
      await vi.waitFor(() => expect(find('deposit').exists()).toBe(true));

      network.override('/thorchain/mimir', { ...mimir, [key]: 1 });
      vi.advanceTimersByTime(10_000);
      await vi.waitFor(() => expect(find('deposit-error').exists()).toBe(true));

      expect(find('deposit-error').text()).toContain(t(`memoless.errors.${error}`, params));
      expect(find('deposit').exists()).toBe(false);
      expect(wrapper.text()).not.toContain(vaultOf('AVAX'));
    });

    it('follows the swap until it is done', async () => {
      await mountDeposit();
      await vi.waitFor(() => expect(find('deposit').exists()).toBe(true));

      network.override(`/memo/${REGISTRATION_HASH}`, { ...registration, used_by_txs: [DEPOSIT_HASH] });
      vi.advanceTimersByTime(10_000);
      await vi.waitFor(() => expect(find('status').exists()).toBe(true));

      expect(find('status').text()).toBe(t('memoless.statusDescription.done'));
      expect(wrapper.text()).toContain(t('memoless.output', { amount: '0.0381', asset: 'ETH' }));
      expect(find('deposit').exists()).toBe(false);
    });

    it('warns when somebody else used the reference', async () => {
      network.override('/tx/status/', txStatus({ amount: '20002' }));
      await mountDeposit(createSwap({ status: 'swapping', depositTxId: DEPOSIT_HASH }));
      await vi.waitFor(() => expect(find('different-deposit').exists()).toBe(true));

      expect(find('different-deposit').text()).toContain('0.00020002 AVAX');
    });

    it('tells not to send anything after the reference expires', async () => {
      await mountDeposit(createSwap({ status: 'expired' }));

      expect(find('status').text()).toBe(t('memoless.statusDescription.expired'));
      expect(wrapper.text()).not.toContain(vaultOf('AVAX'));
    });
  });
});
