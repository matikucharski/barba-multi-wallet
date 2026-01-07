<script setup lang="ts">

import type { Ref } from 'vue';
import {
  assetAmount,
  assetToBase,
  eqAsset,
  type Asset,
  CryptoAmount,
  type TokenAsset, baseToAsset
} from '@xchainjs/xchain-util';
import { ThorchainAMM } from '@xchainjs/xchain-thorchain-amm';
import ConfirmKeystorePassword from '~/components/modals/ConfirmKeystorePassword.vue';
import type { InputEvent, ParsedBalance } from '~/types';
import { useTransferStore } from '~/stores/transfer';
import {
  getFeesWithRatesForAsset,
  getWalletWithSeed,
  validateAddressForChain
} from '~/util/walletUtils';
import { thorchainQuery } from '~/api/thorchainMidgard';
import { getChainForAsset, getDecimalsForAsset, isChainAsset } from '~/util';

const walletStore = useWalletStore();
const transferStore = useTransferStore();
const { t } = useI18n();
const toast = useToast();

const { inputDepositAsset: defaultAsset } = storeToRefs(transferStore);
const { getAssetsForDepositToTradingAccountFromBalance, getParsedAllBalances, getAddressForChain, getAddressForAsset } = storeToRefs(walletStore);

const isLoading = ref(false);
const isConfirmPasswordModalOpen = ref(false);
const isQrCodeModalOpened = ref(false);
const inputAsset = ref(defaultAsset.value || getAssetsForDepositToTradingAccountFromBalance?.value?.[0]) as Ref<Asset | TokenAsset>;
const inputAmount = ref(0);
const destinationAddress = ref(getAddressForChain.value('THOR'));

const txHash = ref(null as null | string);
const txUrl = ref('');

const isEstimationFine = ref(false);

// *** ERROR VARS ***
const txError = ref(null as null | string);
const addressError = ref(null as null | string);
// *** END ERROR VARS ***

const isEstimateButtonDisabled = computed(() => {
  return !(inputAmount.value > 0 && inputAsset.value && !isLoading.value);
});

const isDepositButtonDisabled = computed(() => {
  return !(inputAmount.value > 0 && inputAsset.value && !isLoading.value && isEstimationFine.value);
});

function findBalance(asset: Asset | TokenAsset) {
  return getParsedAllBalances.value.find(bal => eqAsset(asset, bal.asset));
}
async function setMaxAmount() {
  // inputAmountError.value = false;
  if (!inputAsset.value) {
    inputAmount.value = 0;
  } else {
    const balance = findBalance(inputAsset.value) as ParsedBalance;
    if (isChainAsset(inputAsset.value)) {
      const feesWithRates = await getFeesWithRatesForAsset(inputAsset.value, getAddressForAsset.value(inputAsset.value), `TRADE+:${destinationAddress.value}`);
      const fastestFeeWithOverhead = baseToAsset(feesWithRates.fees.fastest.times(1.5)); // TODO - store it in separate store and refresh in background but value here should be taken from store
      console.log('%c MATIdebug: ', 'background: #222; color: #bada55', fastestFeeWithOverhead.amount().toString(), baseToAsset(feesWithRates.fees.fast).amount().toString(), baseToAsset(feesWithRates.fees.average).amount().toString());
      const maxMinusFee = assetAmount(balance.amount, await getDecimalsForAsset(inputAsset.value)).minus(fastestFeeWithOverhead).amount().toNumber();
      inputAmount.value = maxMinusFee < 0 ? 0 : maxMinusFee;
      // console.log('%c MATIdebug: ', 'background: #222; color: #bada55', await thorchainQuery.thorchainCache.getNetworkValues());
    } else {
      inputAmount.value = balance.amount;
    }
  }
}

function filterNumber(event: InputEvent) {
  const inputValue = event.target.value;
  if (/[^0-9.]/.test(inputValue)) {
    event.target.value = inputValue.replace(/[^0-9.]/g, '');
  }
}
/* watchEffect((_onCleanup) => {
  if (inputAsset.value) {
    destinationAddress.value = getAddressForChain.value(inputAsset.value.chain);
  }
}); */
// validate destination address
watchEffect(async () => {
  if (destinationAddress.value) {
    addressError.value = null;
    try {
      const isValid = await validateAddressForChain(destinationAddress.value, 'THOR');
      if (!isValid) {
        addressError.value = 'Invalid address';
      }
    } catch (e) {
      addressError.value = 'Invalid address';
    }
  }
});

async function estimateDepositAsset() {
  txError.value = null;
  isLoading.value = true;
  try {
    const inputDecimals = await getDecimalsForAsset(inputAsset.value);
    const inputBaseAmount = assetToBase(assetAmount(inputAmount.value, inputDecimals));
    const tAMM = new ThorchainAMM(thorchainQuery);

    const estimateDeposit = await tAMM.estimateAddToTradeAccount({
      amount: new CryptoAmount(inputBaseAmount, inputAsset.value),
      address: destinationAddress.value
    });
    // eslint-disable-next-line no-console
    console.log('estimateDeposit', estimateDeposit);
    isEstimationFine.value = estimateDeposit.allowed;
    if (!estimateDeposit.allowed) {
      throw new Error(estimateDeposit.errors.join(','));
    }
  } catch (err: Error | any) {
    txError.value = err.message;
  } finally {
    isConfirmPasswordModalOpen.value = false;
    isLoading.value = false;
  }
}

async function depositAsset(seed: string) {
  txError.value = null;
  isLoading.value = true;
  try {
    const inputDecimals = await getDecimalsForAsset(inputAsset.value);
    const inputBaseAmount = assetToBase(assetAmount(inputAmount.value, inputDecimals));
    const mainnetWallet = await getWalletWithSeed(seed, [getChainForAsset(inputAsset.value)]);
    const tAMM = new ThorchainAMM(thorchainQuery, mainnetWallet);

    const depositResult = await tAMM.addToTradeAccount({
      amount: new CryptoAmount(inputBaseAmount, inputAsset.value),
      address: destinationAddress.value
    });
    // eslint-disable-next-line no-console
    console.log('depositResult', depositResult);
    txUrl.value = depositResult.url;
    txHash.value = depositResult.hash;
    inputAmount.value = 0;
    toast.add({ title: t('successSent'), color: 'green' });
  } catch (err: Error | any) {
    txError.value = err.message;
  } finally {
    isConfirmPasswordModalOpen.value = false;
    isLoading.value = false;
  }
}
</script>

<template>
  <UCard>
    <div class="flex flex-col sm:flex-row">
      <UInput
        v-model.lazy.number="inputAmount"
        type="text"
        pattern="\d+"
        size="xl"
        min="0"
        class="pr-0 sm:pr-2 mb-2 sm:mb-0"
        autocomplete="off"
        :ui="{ icon: { trailing: { pointer: '' } } }"
        @input="filterNumber"
      >
        <template #trailing>
          <UButton
            color="gray"
            variant="ghost"
            label="max"
            :padded="false"
            @click="setMaxAmount"
          />
        </template>
      </UInput>
      <AssetInputMenu v-model="inputAsset" size="xl" class="flex-1" :option-assets="getAssetsForDepositToTradingAccountFromBalance" :balances="getParsedAllBalances" />
    </div>
    <!--    <small class="text-red-600">Raz dwa trzy cztery</small>-->
  </UCard>
  <UCard>
    <UFormGroup :error="addressError" :description="$t('depositAssetAddressDescription')">
      <UInput
        v-model.lazy="destinationAddress"
        type="text"
        size="xl"
        autocomplete="off"
        :ui="{ icon: { trailing: { pointer: '' } } }"
        :placeholder="$t('destinationAddress')"
      >
        <template #trailing>
          <UButton
            color="gray"
            variant="link"
            icon="i-heroicons-qr-code"
            :padded="false"
            @click="isQrCodeModalOpened = true"
          />
        </template>
      </UInput>
    </UFormGroup>
    <UFormGroup class="pt-4">
      <UButton
        v-if="!isEstimationFine"
        color="sky"
        size="xl"
        :disabled="isEstimateButtonDisabled"
        :loading="isLoading"
        @click="estimateDepositAsset()"
      >
        {{ $t('estimateDepositTradeAssetButtonLabel') }}
      </UButton>
      <UButton
        v-else
        color="primary"
        size="xl"
        :disabled="isDepositButtonDisabled"
        :loading="isLoading"
        @click="isConfirmPasswordModalOpen = true"
      >
        {{ $t('sendDepositTradeAssetTransactionButtonLabel') }}
      </UButton>
    </UFormGroup>
  </UCard>
  <UCard v-if="txHash">
    Transaction hash:
    <UButton :to="txUrl" target="_blank" variant="link">
      {{ txHash }}
    </UButton>
  </UCard>

  <UAlert
    v-if="txError"
    icon="i-heroicons-exclamation-triangle"
    color="red"
    variant="outline"
    title="Transfer errors"
    :description="txError"
  />
  <ConfirmKeystorePassword v-model:is-open="isConfirmPasswordModalOpen" v-model:is-loading="isLoading" @confirm="depositAsset" />
  <template v-if="isQrCodeModalOpened">
    <LazyModalsScanQr v-model:is-open="isQrCodeModalOpened" @qr-scanned="address => destinationAddress = address" />
  </template>
</template>

<style scoped>

</style>