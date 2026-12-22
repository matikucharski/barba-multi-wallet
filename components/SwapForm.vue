<script setup lang="ts">
import { ThorchainAMM } from '@xchainjs/xchain-thorchain-amm';
import {
  type AnyAsset,
  type AssetAmount,
  assetAmount,
  assetToBase, assetToString,
  baseToAsset, type Chain,
  CryptoAmount,
  eqAsset, isTradeAsset
} from '@xchainjs/xchain-util';
import { TxType } from '@xchainjs/xchain-thorchain-query';
import type { InputEvent, WalletTransaction } from '~/types';
import { AssetRuneNative } from '~/util/thorClient';
import { thorchainCheckTx, thorchainQuery } from '~/api/thorchainMidgard';
import { THORCHAIN_TRACKER_URL } from '~/api/thorchainEndpoints';
import ConfirmKeystorePassword from '~/components/modals/ConfirmKeystorePassword.vue';
import { chainFullNameMap, getDecimalsForAsset, isChainAsset, AssetBTC, getChainForAsset } from '~/util';
import { utxoAssets, assetsForTrading, allAssets, whitelistedSecuredAssets } from '~/util/whitelistedAssets';
import { getFeesWithRatesForAsset, getWalletWithSeed } from '~/util/walletUtils';
import { useSwapStore } from '~/stores/swap';
// import { bchParams } from '~/util/bchClient';
// import { btcParams } from '~/util/btcClient';
// import { ltcParams } from '~/util/ltcClient';
// import { dogeParams } from '~/util/dogeClient';
// import { secondsToHms } from '~/util/fileUtils';

const { locale } = useI18n();
const config = useRuntimeConfig();
const walletStore = useWalletStore();
const swapStore = useSwapStore();
// const transactionsStore = useTransactionsStore();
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

const { swapInputAsset } = storeToRefs(swapStore);
const { isPoolInactive } = storeToRefs(usePoolsStore());
const inputAsset = ref(AssetRuneNative) as Ref<AnyAsset>;
const outputAsset = ref() as Ref<AnyAsset>;

const inputAmount = ref(0);
const inputChain = ref({ chainFullName: 'Thorchain', chain: 'THOR' });
const destinationAddress = ref(thorAddress.value);
const isCalculatingSwap = ref(false);
const isStreamingSwap = ref(false);
const streamingSwapInterval = ref(3);
const shouldIncludeAffiliateFee = ref(true);
const addressError = ref(null as null | string);
const inputAmountError = ref(false as null | boolean | string);

// *** ESTIMATE DATA ***
const isEstimationValid = ref(false);
const canSwap = ref(false);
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
let estimation = null;
// *** ESTIMATE DATA END ***

// *** SWAP DATA ***
const isDoingSwap = ref(false);
const txHash = ref('');
const txUrl = ref('');
const isConfirmPasswordModalOpen = ref(false);
const swapStatus = ref(null);
// *** SWAP DATA END ***

function resetEstimate() {
  isEstimationValid.value = false;
  canSwap.value = false;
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
  return inputAmount.value > 0 && !!inputAsset.value && !!outputAsset.value && !inactivePoolAsset.value && !isCalculatingSwap.value && !isDoingSwap.value;
}
function canDoSwap() {
  // add canSwap checking
  return isEstimationValid.value && inputAmount.value > 0 && !!inputAsset.value && !!outputAsset.value && !isCalculatingSwap.value && !isDoingSwap.value;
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

async function estimateSwap() {
  const inputDecimals = await getDecimalsForAsset(inputAsset.value);
  const inputBaseAmount = assetToBase(assetAmount(inputAmount.value, inputDecimals));
  isCalculatingSwap.value = true;
  addressError.value = null;
  inputAmountError.value = false;
  try {
    const estimateObject = {
      fromAsset: inputAsset.value,
      amount: new CryptoAmount(inputBaseAmount, inputAsset.value),
      destinationAsset: outputAsset.value,
      destinationAddress: destinationAddress.value,
      interfaceID: '888'
      // toleranceBps
    };
    if (isStreamingSwap.value) {
      Object.assign(estimateObject, { streamingInterval: streamingSwapInterval.value || 3 });
    }
    estimation = await thorchainQuery.quoteSwap(estimateObject);
    // eslint-disable-next-line no-console
    console.log('estimation object', estimation);

    estimateExpirationDate.value = new Date(estimation.expiry).toLocaleString(locale.value);
    canSwap.value = estimation.txEstimate.canSwap;
    isEstimationValid.value = estimation.txEstimate.canSwap;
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
    handleErrorsArray(estimation.txEstimate.errors);
  } catch (err: Error | any) {
    toast.add({ color: 'error', title: `Error while calculating swap: ${err.message}` });
  } finally {
    isCalculatingSwap.value = false;
  }
}

async function doSwap(seed: string) {
  const inputDecimals = await getDecimalsForAsset(inputAsset.value);
  const inputBaseAmount = assetToBase(assetAmount(inputAmount.value, inputDecimals));
  const transactionToInsert: Partial<WalletTransaction> = {
    createdAt: new Date(),
    type: 'swap',
    status: 'pending',
    cryptoIn: assetToString(inputAsset.value),
    cryptoOut: assetToString(outputAsset.value),
    estimatedSwapDuration: 10,
    amountBaseIn: inputBaseAmount.amount().toString()
  };
  isDoingSwap.value = true;
  estimateErrors.value = [];
  try {
    const mainnetWallet = await getWalletWithSeed(seed, [getChainForAsset(inputAsset.value)]);
    const tAMM = new ThorchainAMM(thorchainQuery, mainnetWallet);
    const estimateObject = {
      fromAsset: inputAsset.value,
      amount: new CryptoAmount(inputBaseAmount, inputAsset.value),
      destinationAsset: outputAsset.value,
      destinationAddress: destinationAddress.value,
      interfaceID: '888'
      // toleranceBps
    };
    if (isStreamingSwap.value) {
      Object.assign(estimateObject, { streamingInterval: streamingSwapInterval.value || 3 });
    }
    const estimationRes = await thorchainQuery.quoteSwap(estimateObject);
    estimateErrors.value = estimationRes.txEstimate.errors;
    estimateWarning.value = estimationRes.txEstimate.warning;
    Object.assign(transactionToInsert, { estimatedSwapDuration: estimationRes.txEstimate.totalSwapSeconds });
    const swapResult = await tAMM.doSwap(estimateObject);
    // eslint-disable-next-line no-console
    console.log('swapResult', swapResult);
    Object.assign(transactionToInsert, { txId: swapResult.hash, status: 'success' }); // TODO - remove status: 'success'
    // eslint-disable-next-line no-console
    console.log('%c transactionToInsert: ', 'background: #222; color: #bada55', transactionToInsert);
    // TODO - fix this with new transactions
    /* transactionsStore.$patch((state) => {
      state.transactions.push(transactionToInsert as WalletTransaction);
    }); */
    txUrl.value = swapResult.url;
    txHash.value = swapResult.hash;
    swapStatus.value = 'waiting';
  } catch (err: Error | any) {
    toast.add({ color: 'error', title: `Error doing swap: ${err.message}` });
    estimateErrors.value.push(err.message);
    // eslint-disable-next-line no-console
    console.log('Error doing swap', err);
  } finally {
    isDoingSwap.value = false;
    isEstimationValid.value = false;
    isConfirmPasswordModalOpen.value = false;
  }
}

async function checkTx() {
  const res = await thorchainCheckTx.checkTxProgress(txHash.value);
  // eslint-disable-next-line no-console
  console.log('%c checkTx result: ', 'background: #222; color: #bada55', res);
  if (res.txType === TxType.Unknown) {
    swapStatus.value = 'waiting';
  } else if (res.txType === TxType.Refund) {
    swapStatus.value = 'refunded';
  } else if (res.txType === TxType.Swap) {
    swapStatus.value = res.swapInfo.status;
    await walletStore.fetchAllBalances();
  } else {
    swapStatus.value = 'unknown';
  }
}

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
    <div class="p-0 flex items-center space-x-2">
      <UFormField :label="$t('streamingSwap')" :description="$t('streamingSwapDescription')">
        <USwitch v-model="isStreamingSwap" size="lg" />
      </UFormField>
    </div>
    <div v-if="isStreamingSwap">
      <UFormField :label="$t('streamingSwapInterval')" :description="$t('streamingSwapIntervalDescription')">
        <UInput v-model.number="streamingSwapInterval" placeholder="Streaming swap interval" type="number" min="1" class="w-full" />
      </UFormField>
    </div>
  </UCard>
  <div class="p-3 flex items-center space-x-2">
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

    <UButton v-if="canSwap" size="xl" :loading="isDoingSwap" :disabled="!canDoSwap()" @click="() => isConfirmPasswordModalOpen = true">
      {{ $t('swap') }}
    </UButton>
  </div>
  <div class="p-3">
    <SwapDetailsList
      v-if="canSwap"
      :affiliate-fee="affiliateFee" 
      :affiliate-fee-asset-unit="affiliateFeeAssetUnit" 
      :estimate-expiration-date="estimateExpirationDate"
      :outbound-fee="outboundFee"
      :outbound-fee-asset-unit="outboundFeeAssetUnit"
      :percentage-off="percentageOff"
      :swap-duration="swapDuration"
    />
    <div>
      <UAlert
        v-for="error in estimateErrors"
        :key="error"
        icon="i-heroicons-exclamation-triangle"
        color="error"
        variant="outline"
        title="Swap errors"
        :description="error"
      />
    </div>
  </div>

  <div v-if="txHash" class="p-3">
    <h3>Swap data:</h3>
    <p>
      Transaction url:
      <UButton :to="`${THORCHAIN_TRACKER_URL}/${txHash}`" target="_blank" variant="link">
        {{ txHash }}
      </UButton>
    </p>
    <p>
      <UButton @click="checkTx">
        Check transaction progress
      </UButton>
    </p>
    <p>
      Status: {{ swapStatus }}
    </p>

    <UProgress v-if="swapStatus && swapStatus !== 'Complete'" animation="carousel" />
  </div>
  <ConfirmKeystorePassword v-model:is-open="isConfirmPasswordModalOpen" v-model:is-loading="isDoingSwap" @confirm="doSwap" />
</template>

<style scoped>

</style>