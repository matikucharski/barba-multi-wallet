<script setup lang="ts">
import { type AnyAsset, eqAsset } from '@xchainjs/xchain-util';
import type { Ref } from 'vue';
import ConfirmKeystorePassword from '~/components/modals/ConfirmKeystorePassword.vue';
import type { InputEvent, SwapSummaryRow } from '~/types';
import { secondsToHms } from '~/util/fileUtils';
import { getMemolessTargetAssets, getNetworkName, memolessSourceAssets } from '~/util/memolessAssets';
import { formatAmount, type MemolessQuote, parseAmount, quoteMemolessSwap, registerMemolessSwap } from '~/util/memolessSwap';
import { DEFAULT_PRICE_LIMIT, isPriceLimitValid, toBasisPoints } from '~/util/priceLimit';
import { AssetRuneNative } from '~/util/thorClient';
import { getWalletWithSeed } from '~/util/walletUtils';

const emit = defineEmits<{ registered: [registrationHash: string] }>();

const walletStore = useWalletStore();
const memolessStore = useMemolessStore();
const { thorBalances, getParsedAllBalances, getAddressForAsset } = storeToRefs(walletStore);
const { isPoolInactive } = storeToRefs(usePoolsStore());
const { isPaused } = storeToRefs(useThorchainStatusStore());
const { getErrorMessage } = useMemolessError();
const { t } = useI18n();

const fromAsset = ref() as Ref<AnyAsset | undefined>;
const toAsset = ref() as Ref<AnyAsset | undefined>;
const amount = ref('');
const destinationAddress = ref('');
const refundAddress = ref('');
const priceLimitPercent = ref(DEFAULT_PRICE_LIMIT);

const quote = shallowRef(null as MemolessQuote | null);
const error = ref('');
const isQuoting = ref(false);
const isRegistering = ref(false);
const isConfirmPasswordModalOpen = ref(false);

const targetAssets = computed(() => getMemolessTargetAssets(fromAsset.value));
const inactivePoolAsset = computed(() => [fromAsset.value, toAsset.value].find(asset => isPoolInactive.value(asset)));
const pausedAsset = computed(() => [fromAsset.value, toAsset.value].find(asset => asset && isPaused.value('swap', asset)));
// the swap would be made, but its payout or a refund would wait
const waitingAsset = computed(() => [toAsset.value, fromAsset.value].find(asset => asset && isPaused.value('payout', asset)));
const isSwapBlocked = computed(() => isPaused.value('memoless') || !!pausedAsset.value || !!waitingAsset.value);
const canQuote = computed(() => {
  return !!fromAsset.value && !!toAsset.value && !inactivePoolAsset.value && !isSwapBlocked.value && isPriceLimitValid(priceLimitPercent.value) && !isQuoting.value && !isRegistering.value
    && parseAmount(amount.value) > 0n && !!destinationAddress.value.trim() && !!refundAddress.value.trim();
});
const isRuneMissing = computed(() => {
  const balance = thorBalances.value.find(({ asset }) => eqAsset(asset, AssetRuneNative));
  return !!quote.value && BigInt(balance?.amount.amount().toFixed(0) ?? 0) < quote.value.registrationCost;
});

// addresses belong to a chain, so they can not stay after it is changed. The wallet knows only its own ones
watch(fromAsset, (asset) => {
  refundAddress.value = (asset && getAddressForAsset.value(asset)) || '';
  if (asset && toAsset.value && eqAsset(asset, toAsset.value)) {
    toAsset.value = undefined;
  }
});
watch(toAsset, (asset) => {
  destinationAddress.value = (asset && getAddressForAsset.value(asset)) || '';
});
const params = computed(() => ({
  fromAsset: fromAsset.value,
  toAsset: toAsset.value,
  amount: parseAmount(amount.value),
  destinationAddress: destinationAddress.value,
  refundAddress: refundAddress.value,
  toleranceBps: toBasisPoints(priceLimitPercent.value)
}));
// the quote is valid only for the values it was made for
watch(params, () => {
  quote.value = null;
  error.value = '';
});

function filterNumber(event: InputEvent) {
  event.target.value = event.target.value.replace(/,/g, '.').replace(/[^0-9.]/g, '');
}

async function getQuote() {
  const quotedParams = params.value;
  const isCurrent = () => quotedParams === params.value; // the form can be changed before the response
  isQuoting.value = true;
  error.value = '';
  try {
    const newQuote = await quoteMemolessSwap(quotedParams);
    if (isCurrent()) {
      quote.value = newQuote;
    }
  } catch (err) {
    if (isCurrent()) {
      error.value = getErrorMessage(err);
    }
  } finally {
    isQuoting.value = false;
  }
}

async function register(seed: string) {
  // the form can be changed from now on, because the modal can be closed before the registration is sent
  const acceptedQuote = quote.value;
  isRegistering.value = true;
  error.value = '';
  try {
    if (!acceptedQuote) {
      throw new Error(t('priceLimit.changed'));
    }
    const wallet = await getWalletWithSeed(seed, ['THOR']);
    const hash = await registerMemolessSwap(wallet, acceptedQuote);
    memolessStore.addSwap(hash, acceptedQuote);
    emit('registered', hash);
  } catch (err) {
    error.value = getErrorMessage(err);
  } finally {
    await walletStore.purgeClient('THOR');
    isRegistering.value = false;
    isConfirmPasswordModalOpen.value = false;
  }
}

const summaryRows = computed<SwapSummaryRow[]>(() => {
  if (!quote.value) {
    return [];
  }
  const { fromAsset: from, ...details } = quote.value;
  return [
    { label: t('memoless.youSend'), value: `${formatAmount(details.amount)} – ${formatAmount(details.maxAmount)} ${from.ticker}`, hint: t('memoless.youSendHint') },
    { label: t('memoless.registrationCost'), value: `≈ ${formatAmount(details.registrationCost)} RUNE`, hint: t('memoless.registrationCostHint') },
    { label: t('estimatedSwapDuration'), value: `~ ${secondsToHms(details.durationSeconds)}`, hint: t('memoless.durationHint') }
  ];
});
</script>

<template>
  <UCard>
    <div class="flex flex-col gap-4">
      <UFormField :label="$t('memoless.from')" :description="fromAsset ? $t('memoless.network', { network: getNetworkName(fromAsset) }) : undefined">
        <div class="flex flex-col sm:flex-row gap-2">
          <UInput
            v-model="amount"
            type="text"
            inputmode="decimal"
            size="xl"
            class="flex-1"
            autocomplete="off"
            placeholder="0.0"
            data-test="amount"
            :disabled="isRegistering"
            @input="filterNumber"
          />
          <AssetInputMenu v-model="fromAsset" size="xl" class="flex-1" :option-assets="memolessSourceAssets" :balances="getParsedAllBalances" is-for-swap />
        </div>
      </UFormField>
      <UFormField :label="$t('memoless.to')" :description="toAsset ? $t('memoless.network', { network: getNetworkName(toAsset) }) : undefined">
        <AssetInputMenu v-model="toAsset" size="xl" :option-assets="targetAssets" :balances="getParsedAllBalances" is-for-swap />
      </UFormField>
      <InactivePoolAlert :asset="inactivePoolAsset" />
      <PausedActionAlert v-if="isPaused('memoless')" action="memoless" />
      <PausedActionAlert v-else-if="pausedAsset" action="swap" :asset="pausedAsset" />
      <PausedActionAlert
        v-else-if="waitingAsset"
        action="payout"
        :asset="waitingAsset"
        :description="$t('memoless.errors.payoutsPaused', { details: getNetworkName(waitingAsset) })"
      />
    </div>
  </UCard>

  <UCard>
    <div class="flex flex-col gap-4">
      <UFormField :label="$t('destinationAddress')" :description="toAsset ? $t('memoless.destinationDescription', { asset: toAsset.ticker }) : undefined">
        <AddressInput v-model="destinationAddress" data-test="destination" :disabled="!toAsset || isRegistering" />
      </UFormField>
      <UFormField :label="$t('memoless.refundAddress')" :description="fromAsset ? $t('memoless.refundDescription', { asset: fromAsset.ticker }) : undefined">
        <AddressInput v-model="refundAddress" data-test="refund" :disabled="!fromAsset || isRegistering" />
      </UFormField>
    </div>
  </UCard>

  <UCard>
    <PriceLimitInput v-model="priceLimitPercent" :disabled="isRegistering" />
  </UCard>

  <SwapSummary
    v-if="quote"
    :asset="quote.toAsset"
    :expected-output="quote.expectedOutput"
    :min-output="quote.minOutput"
    :is-in-parts="quote.isInParts"
    :rows="summaryRows"
  />

  <UAlert
    v-if="isRuneMissing"
    icon="i-heroicons-exclamation-triangle"
    color="warning"
    variant="outline"
    :title="$t('memoless.runeMissing', { cost: formatAmount(quote.registrationCost) })"
  />
  <UAlert v-if="error" icon="i-heroicons-exclamation-triangle" color="error" variant="outline" :title="error" data-test="error" />

  <div>
    <UButton v-if="!quote" size="xl" variant="outline" :loading="isQuoting" :disabled="!canQuote" data-test="quote" @click="getQuote">
      {{ $t('estimateSwap') }}
    </UButton>
    <UButton v-else size="xl" :loading="isRegistering" :disabled="isRuneMissing || isSwapBlocked || isRegistering" data-test="register" @click="isConfirmPasswordModalOpen = true">
      {{ $t('memoless.register') }}
    </UButton>
  </div>
  <ConfirmKeystorePassword v-model:is-open="isConfirmPasswordModalOpen" v-model:is-loading="isRegistering" @confirm="register" />
</template>
