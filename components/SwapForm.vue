<script setup lang="ts">
import {
  type AnyAsset,
  type AssetAmount,
  assetAmount,
  assetToBase, assetToString,
  baseToAsset, type Chain,
  CryptoAmount,
  eqAsset, isTradeAsset
} from '@xchainjs/xchain-util';
import type { InputEvent, SwapSummaryRow } from '~/types';
import { AssetRuneNative } from '~/util/thorClient';
import { thorchainQuery } from '~/api/thorchainMidgard';
import ConfirmKeystorePassword from '~/components/modals/ConfirmKeystorePassword.vue';
import { chainFullNameMap, getDecimalsForAsset, isChainAsset, AssetBTC, getChainForAsset } from '~/util';
import { utxoAssets, assetsForTrading, allAssets, whitelistedSecuredAssets } from '~/util/whitelistedAssets';
import { secondsToHms } from '~/util/fileUtils';
import { normalizeAddress, parseAmount } from '~/util/memolessSwap';
import { addShortPriceLimit, DEFAULT_PRICE_LIMIT, hasShortMemo, isPriceLimitValid, readPriceLimit, toBasisPoints } from '~/util/priceLimit';
import { QuotedSwapAMM } from '~/util/quotedSwap';
import { getFeesWithRatesForAsset, getWalletWithSeed } from '~/util/walletUtils';
import { useSwapStore } from '~/stores/swap';
// import { bchParams } from '~/util/bchClient';
// import { btcParams } from '~/util/btcClient';
// import { ltcParams } from '~/util/ltcClient';
// import { dogeParams } from '~/util/dogeClient';

const { locale, t } = useI18n();
const config = useRuntimeConfig();
const walletStore = useWalletStore();
const swapStore = useSwapStore();
const toast = useToast();
// interface StoreRefs {
//   thorAddress: Ref<string>;
//   getParsedThorBalance: Ref<ParsedBalance[]>;
//   getAssetsFromThorBalance: Ref<(chain: Chain) => Asset[]>;
//   getAssetsFromBalance: Ref<Asset[]>;
//   affFee: Ref<number>;
//   chainsToShow: Ref<Chain[]>
// }
const { thorAddress, getParsedAllBalances, affFee, chainsToShow, getAssetsFromBalance, getAddressForAsset } = storeToRefs(walletStore);

const { swapInputAsset, sentSwap } = storeToRefs(swapStore);
const { isPoolInactive } = storeToRefs(usePoolsStore());
const { isPaused } = storeToRefs(useThorchainStatusStore());
const inputAsset = ref(AssetRuneNative) as Ref<AnyAsset>;
const outputAsset = ref() as Ref<AnyAsset>;

const inputAmount = ref(0);
const inputChain = ref({ chainFullName: 'Thorchain', chain: 'THOR' });
const destinationAddress = ref(thorAddress.value);
const isCalculatingSwap = ref(false);
const isStreamingSwap = ref(false);
const streamingSwapInterval = ref(3);
const priceLimitPercent = ref(DEFAULT_PRICE_LIMIT);
const shouldIncludeAffiliateFee = ref(true);
const addressError = ref(null as null | string);
const inputAmountError = ref(false as null | boolean | string);

// *** ESTIMATE DATA ***
const isEstimationValid = ref(false);
const expectedOutput = ref(0);
const affiliateFee = ref(0);
const outboundFee = ref(0);
const affiliateFeeAssetUnit = ref('');
const outboundFeeAssetUnit = ref('');
const swapDuration = ref(null as number | null);
const estimateErrors = ref([]) as Ref<string[]>;
const estimateWarning = ref('');
const estimateExpirationDate = ref(null) as Ref<null | Date | string>;
const pairPrice = ref(null) as Ref<null | AssetAmount>;
const invertPairPrice = ref(false) as Ref<boolean>;
/** What the user accepts. The swap is sent with exactly this memo, because it contains the price limit */
interface AcceptedQuote {
  params: typeof params.value;
  memo: string;
  expectedOutput: bigint;
  minOutput: bigint;
  isInParts: boolean;
  /** Time in ms */
  expiresAt: number;
}
const quote = shallowRef(null as AcceptedQuote | null);
// *** ESTIMATE DATA END ***

// *** SWAP DATA ***
const isDoingSwap = ref(false);
const isConfirmPasswordModalOpen = ref(false);
// *** SWAP DATA END ***

function resetEstimate() {
  isEstimationValid.value = false;
  expectedOutput.value = 0;
  estimateErrors.value = [];
  inputAmountError.value = false;
}

useAssetFromWallet(swapInputAsset, isDoingSwap, (asset) => {
  const chain = getChainForAsset(asset);
  inputAsset.value = asset;
  inputAmount.value = 0;
  inputChain.value = { chain, chainFullName: chainFullNameMap[chain] };
  resetEstimate();
});

// not every pair can be swapped, e.g. a trade asset can not be swapped to a secured one
watch(inputAsset, () => {
  if (inputAsset.value && outputAsset.value && !outputAssets().some(asset => eqAsset(asset, outputAsset.value))) {
    outputAsset.value = undefined;
    resetEstimate();
  }
});

const params = computed(() => ({
  fromAsset: inputAsset.value,
  toAsset: outputAsset.value,
  amount: inputAmount.value,
  destinationAddress: destinationAddress.value,
  streamingInterval: isStreamingSwap.value ? streamingSwapInterval.value || 3 : undefined,
  toleranceBps: toBasisPoints(priceLimitPercent.value)
}));
// the quote is valid only for the values it was made for
watch(params, () => {
  isEstimationValid.value = false;
  quote.value = null;
});

watchEffect(async (_onCleanup) => {
  if (inputAmount.value && inputAsset.value && outputAsset.value && affFee.value) {
    isEstimationValid.value = false;
    const inputCryptoAmount = new CryptoAmount(assetToBase(assetAmount(inputAmount.value)), inputAsset.value);
    const out = await thorchainQuery.convert(inputCryptoAmount, outputAsset.value);
    const inputInRune = eqAsset(inputAsset.value, AssetRuneNative) ? inputCryptoAmount : await thorchainQuery.convert(inputCryptoAmount, AssetRuneNative);

    expectedOutput.value = out?.assetAmount?.amount?.()?.toNumber?.() || 0;
    // taking affiliate fee for very small swaps results in error
    shouldIncludeAffiliateFee.value = inputInRune.assetAmount.times(affFee.value).div(10000).gt(0.025);
  }
});

watchEffect((_onCleanup) => {
  if (inputAmount.value && inputAsset.value) {
    if (eqAsset(inputAsset.value, AssetBTC) && inputAmount.value <= 0.0015) { // it is error on thornode api endpoint always thrown
      inputAmountError.value = 'Amount too small';
    }
  }
});

watchEffect(async (_onCleanup) => {
  if (inputAsset.value && outputAsset.value) {
    const outputPrice = await thorchainQuery.convert(new CryptoAmount(assetToBase(assetAmount(1)), inputAsset.value), outputAsset.value);
    pairPrice.value = outputPrice?.assetAmount;
  }
});

const amountToNumber = computed(() => {
  if (invertPairPrice.value && pairPrice.value) {
    return assetAmount(1).div(pairPrice.value).amount().toNumber();
  }
  return pairPrice.value?.amount?.().toNumber?.() || 0;
});

watchEffect((_onCleanup) => {
  if (outputAsset.value) {
    destinationAddress.value = getAddressForAsset.value(outputAsset.value);
  }
});

// such assets can not be chosen from the list, but the wallet panel can open the form with one of them
const inactivePoolAsset = computed(() => [inputAsset.value, outputAsset.value].find(asset => isPoolInactive.value(asset)));
const pausedAsset = computed(() => [inputAsset.value, outputAsset.value].find(asset => asset && isPaused.value('swap', asset)));
// such a swap is possible, but its payout (or a refund of the input) would wait. Assets kept on THORChain are not sent out
const waitingAsset = computed(() => [outputAsset.value, inputAsset.value].find(asset => asset && getChainForAsset(asset) !== 'THOR' && isPaused.value('payout', asset)));

function selectFirstAssetFromChain(chain: Chain) {
  inputAsset.value = walletStore.getAssetsFromBalance(chain)[0];
}

const chainOptions = computed(() => {
  return chainsToShow.value.map(chain => ({ chain, chainFullName: chainFullNameMap[chain] }));
});

const percentageOff = computed(() => {
  return (config.public.affiliateBps - affFee.value) / config.public.affiliateBps * 100;
});

// const tAMM = new ThorchainAMM(thorchainQuery);

function canDoEstimate() {
  return inputAmount.value > 0 && !!inputAsset.value && !!outputAsset.value && isPriceLimitValid(priceLimitPercent.value) && !inactivePoolAsset.value && !pausedAsset.value && !isCalculatingSwap.value && !isDoingSwap.value;
}
function canDoSwap() {
  return isEstimationValid.value && inputAmount.value > 0 && !!inputAsset.value && !!outputAsset.value && !pausedAsset.value && !isCalculatingSwap.value && !isDoingSwap.value;
}
function findBalance(asset: AnyAsset) {
  return getParsedAllBalances.value.find(bal => eqAsset(asset, bal.asset));
}

async function setMaxAmount() {
  inputAmountError.value = false;
  if (!inputAsset.value) {
    inputAmount.value = 0;
  } else {
    const balance = findBalance(inputAsset.value);
    if (isChainAsset(inputAsset.value)) {
      if (eqAsset(inputAsset.value, AssetRuneNative)) {
        inputAmount.value = balance.amount - 0.2 <= 0 ? 0 : balance.amount - 0.2; // for now make it hardcoded as a larger value for RUNE
      } else {
        const feesWithRates = await getFeesWithRatesForAsset(inputAsset.value, getAddressForAsset.value(inputAsset.value), `=:${assetToString(inputAsset.value)}:${destinationAddress.value}`);
        const fastestFeeWithOverhead = baseToAsset(feesWithRates.fees.fastest.times(1.5)); // TODO - store it in separate store and refresh in background but value here should be taken from store
        const maxMinusFee = assetAmount(balance.amount, await getDecimalsForAsset(inputAsset.value)).minus(fastestFeeWithOverhead).amount().toNumber();
        inputAmount.value = maxMinusFee < 0 ? 0 : maxMinusFee;
        // console.log('%c MATIdebug: ', 'background: #222; color: #bada55', await thorchainQuery.thorchainCache.getNetworkValues());
      }
    } else {
      inputAmount.value = balance.amount;
    }
  }
}

function handleErrorsArray(errors: string[]) {
  const oneErrorString = errors.join('');
  if (oneErrorString.includes('bad destination address')) {
    addressError.value = 'Invalid address';
  }
  if (oneErrorString.includes('is less than reccommended Min Amount')) {
    inputAmountError.value = 'Amount less than min amount';
  }
  if (oneErrorString.includes('failed to simulate swap: fail swap, not enough fee')) {
    inputAmountError.value = 'Amount is too low to pay fee';
  }
}

async function getQuoteRequest({ fromAsset, toAsset, amount, destinationAddress, streamingInterval }: typeof params.value) {
  return {
    fromAsset,
    amount: new CryptoAmount(assetToBase(assetAmount(amount, await getDecimalsForAsset(fromAsset))), fromAsset),
    destinationAsset: toAsset,
    destinationAddress: normalizeAddress(destinationAddress),
    interfaceID: '888',
    ...(streamingInterval && { streamingInterval })
  };
}

async function getQuoteWithPriceLimit(quotedParams: typeof params.value) {
  const { fromAsset, toleranceBps } = quotedParams;
  const request = await getQuoteRequest(quotedParams);
  try {
    return await thorchainQuery.quoteSwap({ ...request, liquidityToleranceBps: toleranceBps });
  } catch (error) {
    // The library hides the reason, but it can be a memo in which the limit does not fit.
    // The same swap has a quote without the limit then. Any other problem is reported again
    if (hasShortMemo(fromAsset)) {
      return getQuoteWithShortPriceLimit(request, toleranceBps);
    }
    throw error;
  }
}

async function getQuoteWithShortPriceLimit(request: Awaited<ReturnType<typeof getQuoteRequest>>, toleranceBps: number) {
  const estimation = await thorchainQuery.quoteSwap(request);
  if (!estimation.txEstimate.canSwap) {
    return estimation;
  }
  const memo = addShortPriceLimit(estimation.memo, toThorchainAmount(estimation.txEstimate.netOutput), toleranceBps);
  if (!memo) {
    throw new Error(t('memoless.errors.addressTooLong'));
  }
  return { ...estimation, memo };
}

async function estimateSwap() {
  const quotedParams = params.value;
  isCalculatingSwap.value = true;
  addressError.value = null;
  inputAmountError.value = false;
  try {
    const estimation = await getQuoteWithPriceLimit(quotedParams);
    if (quotedParams !== params.value) {
      return; // the form was changed before the response
    }
    // eslint-disable-next-line no-console
    console.log('estimation object', estimation);

    const { minOutput, isInParts } = readPriceLimit(estimation.memo);
    if (estimation.txEstimate.canSwap && !minOutput) {
      throw new Error(t('priceLimit.missing'));
    }
    estimateExpirationDate.value = new Date(estimation.expiry).toLocaleString(locale.value);
    expectedOutput.value = estimation.txEstimate.netOutput.assetAmount.amount().toNumber();
    affiliateFee.value = estimation.txEstimate.totalFees.affiliateFee.assetAmount.amount().toNumber();
    affiliateFeeAssetUnit.value = estimation.txEstimate.totalFees.affiliateFee.asset.ticker;
    outboundFee.value = estimation.txEstimate.totalFees.outboundFee.assetAmount.amount().toNumber();
    outboundFeeAssetUnit.value = estimation.txEstimate.totalFees.outboundFee.asset.ticker;
    estimateErrors.value = estimation.txEstimate.errors;
    estimateWarning.value = estimation.txEstimate.warning;
    swapDuration.value = isTradeAsset(inputAsset.value) || isTradeAsset(outputAsset.value) ? 1 : estimation.txEstimate.totalSwapSeconds;
    // better calculation (still flawed) of estimated transaction time - but not working with streaming swaps
    // swapDuration.value = await thorchainQuery.outboundDelay(estimation.txEstimate.netOutput);
    quote.value = {
      params: quotedParams,
      memo: estimation.memo,
      expectedOutput: toThorchainAmount(estimation.txEstimate.netOutput),
      minOutput,
      isInParts,
      expiresAt: estimation.expiry.getTime()
    };
    isEstimationValid.value = estimation.txEstimate.canSwap;
    handleErrorsArray(estimation.txEstimate.errors);
  } catch (err: Error | any) {
    toast.add({ color: 'error', title: `Error while calculating swap: ${err.message}` });
  } finally {
    isCalculatingSwap.value = false;
  }
}

/** Integer with 8 decimals, the same as in the memo */
function toThorchainAmount({ assetAmount }: CryptoAmount) {
  return parseAmount(assetAmount.amount().toFixed());
}

async function doSwap(seed: string) {
  // the form can be changed from now on, because the modal can be closed before the swap is sent
  const acceptedQuote = quote.value;
  isDoingSwap.value = true;
  estimateErrors.value = [];
  try {
    if (!acceptedQuote) {
      throw new Error(t('priceLimit.changed'));
    }
    if (Date.now() >= acceptedQuote.expiresAt) {
      throw new Error(t('memoless.errors.quoteExpired'));
    }
    const { params: { fromAsset, toAsset }, memo, minOutput } = acceptedQuote;
    // made without the limit, because the accepted memo already has it
    const request = await getQuoteRequest(acceptedQuote.params);
    const mainnetWallet = await getWalletWithSeed(seed, [getChainForAsset(fromAsset)]);
    const { txEstimate } = await thorchainQuery.quoteSwap(request);
    estimateWarning.value = txEstimate.warning;
    if (!txEstimate.canSwap) {
      throw new Error(txEstimate.errors.join('\n'));
    }
    // THORChain would only refund such a swap, and take the network fee
    if (toThorchainAmount(txEstimate.netOutput) < minOutput) {
      throw new Error(t('priceLimit.exceeded'));
    }
    const { hash } = await new QuotedSwapAMM(thorchainQuery, mainnetWallet, memo).doSwap(request);
    sentSwap.value = {
      hash,
      fromAsset,
      toAsset,
      amount: request.amount.assetAmount.amount().toFixed(),
      expectedOutput: txEstimate.netOutput.assetAmount.amount().toFixed(),
      destinationAddress: request.destinationAddress,
      durationSeconds: txEstimate.totalSwapSeconds
    };
  } catch (err: Error | any) {
    toast.add({ color: 'error', title: `Error doing swap: ${err.message}` });
    estimateErrors.value.push(err.message);
    // eslint-disable-next-line no-console
    console.log('Error doing swap', err);
  } finally {
    isDoingSwap.value = false;
    isEstimationValid.value = false;
    isConfirmPasswordModalOpen.value = false;
    if (acceptedQuote) {
      await walletStore.purgeClient(getChainForAsset(acceptedQuote.params.fromAsset));
    }
  }
}

const summaryRows = computed<SwapSummaryRow[]>(() => [
  { label: t('outboundFee'), value: `${outboundFee.value} ${outboundFeeAssetUnit.value}` },
  { label: t('affiliateFee'), value: `${affiliateFee.value} ${affiliateFeeAssetUnit.value}`, badge: percentageOff.value > 0 ? `${percentageOff.value}% off` : undefined },
  { label: t('estimatedSwapDuration'), value: `~ ${secondsToHms(swapDuration.value)}` },
  { label: t('estimationValidUntil'), value: `${estimateExpirationDate.value}` }
]);

function filterNumber(event: InputEvent) {
  const inputValue = event.target.value;
  if (/[^0-9.]/.test(inputValue)) {
    event.target.value = inputValue.replace(/[^0-9.]/g, '');
  }
}

function outputAssets() {
  if (eqAsset(inputAsset.value, AssetRuneNative)) {
    return allAssets;
  }
  if (isTradeAsset(inputAsset.value)) {
    return assetsForTrading.filter(asset => !eqAsset(asset, inputAsset.value));
  }
  // L1 and secured assets can be swapped with each other. L1 asset and its own secured version are left out,
  // because deposit and withdraw convert them 1:1 without the swap fee
  return [...utxoAssets, ...whitelistedSecuredAssets].filter((asset) => {
    return asset.chain !== inputAsset.value.chain || asset.symbol !== inputAsset.value.symbol;
  });
}

</script>

<template>
  <UCard>
    <ChainSelect v-model:chain="inputChain" :option-chains="chainOptions" @chain-selected="selectFirstAssetFromChain" />
    <div class="flex flex-col sm:flex-row gap-2 pb-3">
      <UInput
        v-model.lazy.number="inputAmount"
        type="text"
        pattern="\d+"
        size="xl"
        min="0"
        class="flex-1"
        autocomplete="off"
        :color="inputAmountError ? 'error' : 'neutral'"
        :highlight="!!inputAmountError"
        @input="filterNumber"
        @change="inputAmountError = false"
      >
        <template #trailing>
          <UButton
            color="neutral"
            variant="ghost"
            label="max"
            size="xs"
            @click="setMaxAmount"
          />
        </template>
      </UInput>
      <AssetInputMenu v-model="inputAsset" size="xl" class="flex-1" :option-assets="getAssetsFromBalance(inputChain.chain)" :balances="getParsedAllBalances" is-for-swap />
    </div>

    <USeparator icon="i-heroicons-arrows-up-down-16-solid" />

    <div class="flex flex-col sm:flex-row gap-2 pt-3">
      <UInput v-model="expectedOutput" disabled :loading="isCalculatingSwap" class="flex-1" size="xl" />
      <AssetInputMenu v-model="outputAsset" size="xl" class="flex-1" :option-assets="outputAssets()" :balances="getParsedAllBalances" is-for-swap />
    </div>
    <InactivePoolAlert :asset="inactivePoolAsset" class="mt-3" />
    <PausedActionAlert v-if="pausedAsset" action="swap" :asset="pausedAsset" class="mt-3" />
    <PausedActionAlert v-else-if="waitingAsset" action="payout" :asset="waitingAsset" class="mt-3" />
    <div v-if="inputAsset && outputAsset" class="mt-3">
      <small>
        1
        <span>{{ invertPairPrice ? outputAsset?.ticker : inputAsset?.ticker }}</span>
        <UIcon name="i-heroicons-arrows-right-left-16-solid" class="align-text-bottom cursor-pointer transition-transform hover:rotate-180" @click="invertPairPrice = !invertPairPrice" />
        {{ amountToNumber }}
        <span>{{ invertPairPrice ? inputAsset?.ticker : outputAsset?.ticker }}</span>
      </small>
    </div>
  </UCard>

  <UCard>
    <EditDestinationAddressInput v-model:address="destinationAddress" v-model:error="addressError" :output-asset="outputAsset" />
  </UCard>

  <UCard>
    <div class="flex flex-col gap-4">
      <PriceLimitInput v-model="priceLimitPercent" :disabled="isDoingSwap" />
      <UFormField :label="$t('streamingSwap')" :description="$t('streamingSwapDescription')">
        <USwitch v-model="isStreamingSwap" size="lg" />
      </UFormField>
      <UFormField v-if="isStreamingSwap" :label="$t('streamingSwapInterval')" :description="$t('streamingSwapIntervalDescription')">
        <UInput v-model.number="streamingSwapInterval" placeholder="Streaming swap interval" type="number" min="1" class="w-full" />
      </UFormField>
    </div>
  </UCard>

  <SwapSummary
    v-if="isEstimationValid && quote"
    :asset="quote.params.toAsset"
    :expected-output="quote.expectedOutput"
    :min-output="quote.minOutput"
    :is-in-parts="quote.isInParts"
    :rows="summaryRows"
  />

  <UAlert
    v-for="error in estimateErrors"
    :key="error"
    icon="i-heroicons-exclamation-triangle"
    color="error"
    variant="outline"
    title="Swap errors"
    :description="error"
  />

  <div>
    <UButton
      v-if="!isEstimationValid"
      size="xl"
      variant="outline"
      :loading="isCalculatingSwap"
      :disabled="!canDoEstimate()"
      @click="estimateSwap"
    >
      {{ $t('estimateSwap') }}
    </UButton>
    <UButton v-else size="xl" :loading="isDoingSwap" :disabled="!canDoSwap()" @click="() => isConfirmPasswordModalOpen = true">
      {{ $t('swap') }}
    </UButton>
  </div>

  <ConfirmKeystorePassword v-model:is-open="isConfirmPasswordModalOpen" v-model:is-loading="isDoingSwap" @confirm="doSwap" />
</template>

<style scoped>

</style>