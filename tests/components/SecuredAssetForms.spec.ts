import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import { type Component, defineComponent, h } from 'vue';
import { useNuxtApp } from '#imports';
import { UApp } from '#components';
import { type Asset, assetFromStringEx, assetToString, AssetType, baseAmount, isSecuredAsset, type SecuredAsset } from '@xchainjs/xchain-util';
import type { Client as UTXOClient } from '@xchainjs/xchain-utxo';
import { findEntry, replayNetwork, securedAssetsCapture } from '../helpers/replayNetwork';
import { withPriceLimits } from '../helpers/swapQuote';
import AssetsList from '~/components/AssetsList.vue';
import DepositAssetForm from '~/components/DepositAssetForm.vue';
import SendForm from '~/components/SendForm.vue';
import SwapForm from '~/components/SwapForm.vue';
import WithdrawAssetForm from '~/components/WithdrawAssetForm.vue';
import ConfirmKeystorePassword from '~/components/modals/ConfirmKeystorePassword.vue';
import { useSwapStore } from '~/stores/swap';
import { useTransferStore } from '~/stores/transfer';
import { useWalletStore } from '~/stores/wallet';
import { thorClient } from '~/util/thorClient';
import { getClientForChain } from '~/util/walletUtils';

// public BIP39 test vector and an address derived from it, never use it for real funds
const TEST_SEED = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const LTC_ADDRESS = 'ltc1qjmxnz78nmc8nq77wuxh25n2es7rzm5c2rkk4wh';
const capture = withPriceLimits(securedAssetsCapture);
const ltcInbound = findEntry('/thorchain/inbound_addresses', capture).body.find((inbound: any) => inbound.chain === 'LTC');

// the wallet panel navigates to the page of the form, which is mounted directly here
mockNuxtImport('navigateTo', () => vi.fn());

// Only methods of clients which broadcast are replaced, everything before them is the code used by the app
describe('forms with secured assets', () => {
  let network: ReturnType<typeof replayNetwork>;
  let wrapper: VueWrapper;
  let walletStore: ReturnType<typeof useWalletStore>;
  let transferStore: ReturnType<typeof useTransferStore>;
  let ltcClient: UTXOClient;
  let now = Date.now();

  // labels are translated, the locale of the test runtime follows the environment
  function t(key: string): string {
    return useNuxtApp().$i18n.t(key);
  }

  function button(label: string) {
    return wrapper.findAll('button').find(element => element.text() === label);
  }

  // forms rely on providers (tooltips, toasts) which the app root sets up
  async function mountForm(form: Component): Promise<any> {
    const walletPanel = () => h(AssetsList, { isSidebarOpen: true });
    wrapper = await mountSuspended(defineComponent({ render: () => h(UApp, null, { default: () => [h(form), walletPanel()] }) }));
    await flushPromises();
    return wrapper.findComponent(form).vm;
  }

  function confirmPassword() {
    wrapper.findComponent(ConfirmKeystorePassword).vm.$emit('confirm', TEST_SEED);
  }

  beforeEach(async () => {
    // xchainjs keeps pools and inbound addresses for a few seconds, so every test starts later than the previous one
    now += 60_000;
    vi.useFakeTimers({ toFake: ['Date'], now });
    network = replayNetwork({ capture });
    ltcClient = await getClientForChain('LTC') as UTXOClient;
    walletStore = useWalletStore();
    transferStore = useTransferStore();
    walletStore.$reset();
    transferStore.$reset();
    walletStore.$patch({
      isSignedIn: true,
      chainsToShow: ['THOR', 'LTC'],
      thorAddress: capture.address,
      ltcAddress: LTC_ADDRESS,
      ltcBalances: [{ asset: assetFromStringEx('LTC.LTC') as Asset, amount: baseAmount(200_000_000, 8) }]
    });
    await walletStore.fetchChainBalance('THOR');
  });
  afterEach(async () => {
    wrapper.unmount();
    vi.restoreAllMocks();
    vi.useRealTimers();
    // no form leaves the seed in the clients
    await flushPromises();
    await expect(thorClient.getAddressAsync()).rejects.toThrow();
    await expect(ltcClient.getAddressAsync()).rejects.toThrow();
    walletStore.$reset();
    transferStore.$reset();
    network.restore();
  });

  describe('SendForm', () => {
    it('sends the asset chosen in the wallet from the THORChain account', async () => {
      const thorTransfer = vi.spyOn(thorClient, 'transfer').mockResolvedValue('SENDHASH');
      const ltcTransfer = vi.spyOn(ltcClient, 'transfer').mockResolvedValue('WRONGCHAIN');
      vi.spyOn(thorClient, 'getFees').mockResolvedValue({ type: 'base' as any, average: baseAmount(2_000_000, 8), fast: baseAmount(2_000_000, 8), fastest: baseAmount(2_000_000, 8) });
      transferStore.$patch({ inputSendAsset: assetFromStringEx('LTC-LTC') });
      const form = await mountForm(SendForm);

      expect(assetToString(form.inputAsset)).toBe('LTC-LTC');
      expect(form.inputChain.chain).toBe('THOR');

      form.inputAmount = 0.5;
      form.destinationAddress = LTC_ADDRESS;
      await vi.waitFor(() => expect(form.addressError).toBe('Invalid address'));
      form.destinationAddress = capture.address;
      await vi.waitFor(() => expect(form.addressError).toBeNull());
      confirmPassword();
      await vi.waitFor(() => expect(form.txHash).toBe('SENDHASH'));

      expect(ltcTransfer).not.toHaveBeenCalled();
      expect(thorTransfer).toHaveBeenCalledTimes(1);
      const [params] = thorTransfer.mock.calls[0];
      expect(assetToString(params.asset)).toBe('LTC-LTC');
      expect(params.amount.amount().toString()).toBe('50000000');
      expect(params.recipient).toBe(capture.address);
    });
  });

  describe('SwapForm', () => {
    async function selectAssets(input: string, output?: string) {
      const form = await mountForm(SwapForm);
      form.inputAsset = assetFromStringEx(input);
      await flushPromises();
      if (output) {
        form.outputAsset = assetFromStringEx(output);
        await flushPromises();
      }
      return form;
    }
    const names = (assets: Asset[]) => assets.map(asset => assetToString(asset));

    it('offers L1 and secured assets for a secured asset, but not its own L1 version', async () => {
      const form = await selectAssets('LTC-LTC');
      const outputs = names(form.outputAssets());

      expect(outputs).toEqual(expect.arrayContaining(['BTC.BTC', 'BTC-BTC', 'DOGE.DOGE', 'ETH-ETH']));
      expect(outputs).not.toContain('LTC-LTC');
      expect(outputs).not.toContain('LTC.LTC');
      expect(outputs.filter(asset => asset.includes('~'))).toEqual([]); // the protocol refuses secured <-> trade swaps
    });

    it('does not offer secured assets for a trade asset', async () => {
      const form = await selectAssets('LTC~LTC');

      expect(names(form.outputAssets())).toContain('BTC~BTC');
      expect(form.outputAssets().filter((asset: Asset) => isSecuredAsset(asset))).toEqual([]);
    });

    it('swaps secured assets on the THORChain account', async () => {
      const deposit = vi.spyOn(thorClient, 'deposit').mockResolvedValue('SWAPHASH');
      const quote = findEntry('liquidity_tolerance_bps=300', capture).body;
      const form = await selectAssets('LTC-LTC', 'ETH-ETH');
      expect(form.destinationAddress).toBe(capture.address);

      form.inputAmount = Number(capture.swap.amount);
      await flushPromises();
      await button(t('estimateSwap')).trigger('click');
      await vi.waitFor(() => expect(form.isCalculatingSwap).toBe(false));
      expect(form.estimateErrors).toEqual([]);
      expect(form.isEstimationValid).toBe(true);
      expect(form.expectedOutput).toBe(Number(quote.expected_amount_out) / 1e8);
      expect(form.outboundFee).toBe(0);

      confirmPassword();
      await vi.waitFor(() => expect(useSwapStore().sentSwap?.hash).toBe('SWAPHASH'));

      expect(deposit).toHaveBeenCalledTimes(1);
      const [params] = deposit.mock.calls[0];
      expect(assetToString(params.asset)).toBe('LTC-LTC');
      expect(params.amount.amount().toString()).toBe('100000000');
      expect(quote.memo.split(':')).toHaveLength(4); // with the price limit
      expect(params.memo).toBe(quote.memo);
    });
  });

  describe('DepositAssetForm', () => {
    it('converts L1 asset to the secured asset by default', async () => {
      vi.spyOn(ltcClient, 'getFeeRates').mockResolvedValue({ average: 1, fast: 2, fastest: 10 });
      const transfer = vi.spyOn(ltcClient, 'transfer').mockResolvedValue('DEPOSITHASH');
      const form = await mountForm(DepositAssetForm);
      form.inputAmount = 0.5;
      await flushPromises();
      expect(wrapper.text()).toContain(t('depositSecuredAssetAddressDescription'));

      await button(t('estimateDeposit')).trigger('click');
      await vi.waitFor(() => expect(form.isEstimationFine).toBe(true));
      await flushPromises();
      expect(button(t('depositToSecuredAsset'))).toBeDefined();
      confirmPassword();
      await vi.waitFor(() => expect(form.txHash).toBe('DEPOSITHASH'));

      expect(transfer).toHaveBeenCalledTimes(1);
      expect(transfer.mock.calls[0][0]).toMatchObject({ recipient: ltcInbound.address, memo: `SECURE+:${capture.address}` });
    });

    it('requires a new estimate after the target is changed to the trade asset', async () => {
      const form = await mountForm(DepositAssetForm);
      form.inputAmount = 0.5;
      await flushPromises();
      await button(t('estimateDeposit')).trigger('click');
      await vi.waitFor(() => expect(form.isEstimationFine).toBe(true));
      await flushPromises();
      expect(button(t('depositToSecuredAsset'))).toBeDefined();

      form.targetType = AssetType.TRADE;
      await flushPromises();
      expect(form.isEstimationFine).toBe(false);

      await button(t('estimateDeposit')).trigger('click');
      await vi.waitFor(() => expect(form.isEstimationFine).toBe(true));
      await flushPromises();
      expect(button(t('depositToTradeAccount'))).toBeDefined();
    });
  });

  describe('WithdrawAssetForm', () => {
    it('withdraws the secured asset chosen in the wallet to L1 address', async () => {
      const deposit = vi.spyOn(thorClient, 'deposit').mockResolvedValue('WITHDRAWHASH');
      transferStore.$patch({ inputAsset: assetFromStringEx('LTC-LTC') as SecuredAsset });
      const form = await mountForm(WithdrawAssetForm);
      expect(form.destinationAddress).toBe(LTC_ADDRESS);

      form.inputAmount = 0.5;
      await flushPromises();
      await button(t('estimateWithdraw')).trigger('click');
      await vi.waitFor(() => expect(form.isEstimationFine).toBe(true));
      await flushPromises();
      expect(wrapper.text()).toContain(`${Number(ltcInbound.outbound_fee) / 1e8} LTC`);
      confirmPassword();
      await vi.waitFor(() => expect(form.txHash).toBe('WITHDRAWHASH'));

      expect(deposit).toHaveBeenCalledTimes(1);
      const [params] = deposit.mock.calls[0];
      expect(assetToString(params.asset)).toBe('LTC-LTC');
      expect(params.amount.amount().toString()).toBe('50000000');
      expect(params.memo).toBe(`SECURE-:${LTC_ADDRESS}`);
    });

    it('shows why the withdrawal is not possible', async () => {
      transferStore.$patch({ inputAsset: assetFromStringEx('LTC-LTC') as SecuredAsset });
      const form = await mountForm(WithdrawAssetForm);
      form.inputAmount = 0.001;
      await flushPromises();
      await button(t('estimateWithdraw')).trigger('click');
      await vi.waitFor(() => expect(form.txError).toContain('Amount is too low to pay the outbound fee'));
      await flushPromises();

      expect(wrapper.text()).toContain('Amount is too low to pay the outbound fee');
      expect(button(t('withdraw'))).toBeUndefined();
    });
  });

  // the panel can be used on every page, also when the form it leads to is already opened
  describe('asset chosen in the wallet panel', () => {
    const name = (asset: Asset) => asset && assetToString(asset);
    // the very same objects as balances of the wallet, like in the panel
    const owned = (asset: string) => walletStore.getParsedAllBalances.find(balance => balance.assetString === asset).asset;
    const walletPanel = () => wrapper.findComponent(AssetsList).vm as any;

    it('is selected in the opened swap form, together with its chain', async () => {
      const form = await mountForm(SwapForm);
      expect(name(form.inputAsset)).toBe('THOR.RUNE');

      walletPanel().swapAction(owned('LTC.LTC'));
      await flushPromises();
      expect(name(form.inputAsset)).toBe('LTC.LTC');
      expect(form.inputChain.chain).toBe('LTC');

      form.inputAmount = 1;
      walletPanel().swapAction(owned('BTC-BTC'));
      await flushPromises();
      expect(name(form.inputAsset)).toBe('BTC-BTC');
      expect(form.inputChain.chain).toBe('THOR');
      expect(form.inputAmount).toBe(0); // the amount was meant for the previous asset
    });

    it('is selected again after another asset was selected in the form', async () => {
      const form = await mountForm(SwapForm);
      walletPanel().swapAction(owned('BTC-BTC'));
      await flushPromises();
      form.inputAsset = assetFromStringEx('THOR.RUNE');
      await flushPromises();

      walletPanel().swapAction(owned('BTC-BTC'));
      await flushPromises();

      expect(name(form.inputAsset)).toBe('BTC-BTC');
    });

    it('clears the output which can not be swapped from it', async () => {
      const form = await mountForm(SwapForm);
      walletPanel().swapAction(owned('LTC-LTC'));
      await flushPromises();
      form.outputAsset = assetFromStringEx('ETH-ETH');
      await flushPromises();

      walletPanel().swapAction(owned('BTC-BTC'));
      await flushPromises();
      expect(name(form.outputAsset)).toBe('ETH-ETH');

      walletPanel().swapAction(assetFromStringEx('BTC~BTC'));
      await flushPromises();
      expect(form.outputAsset).toBeUndefined();
    });

    it('is ignored while the swap is being sent', async () => {
      const form = await mountForm(SwapForm);
      walletPanel().swapAction(owned('LTC-LTC'));
      await flushPromises();

      form.isDoingSwap = true;
      walletPanel().swapAction(owned('BTC-BTC'));
      await flushPromises();

      expect(name(form.inputAsset)).toBe('LTC-LTC');
    });

    it('is selected in opened send, deposit and withdraw forms', async () => {
      vi.spyOn(thorClient, 'getFees').mockResolvedValue({ type: 'base' as any, average: baseAmount(2_000_000, 8), fast: baseAmount(2_000_000, 8), fastest: baseAmount(2_000_000, 8) });
      const sendForm = await mountForm(SendForm);
      walletPanel().sendAction(owned('BTC-BTC'));
      await flushPromises();
      expect(name(sendForm.inputAsset)).toBe('BTC-BTC');
      wrapper.unmount();

      const withdrawForm = await mountForm(WithdrawAssetForm);
      for (const asset of ['BTC-BTC', 'LTC-LTC']) {
        walletPanel().withdrawAction(owned(asset));
        await flushPromises();
        expect(name(withdrawForm.inputAsset)).toBe(asset);
      }
      expect(withdrawForm.destinationAddress).toBe(LTC_ADDRESS);
      wrapper.unmount();

      const depositForm = await mountForm(DepositAssetForm);
      depositForm.inputAsset = assetFromStringEx('DOGE.DOGE');
      walletPanel().depositAction(owned('LTC.LTC'));
      await flushPromises();
      expect(name(depositForm.inputAsset)).toBe('LTC.LTC');
    });
  });
});
