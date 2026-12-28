<script setup lang="ts">

import type { Ref } from 'vue';
import {
  assetAmount,
  assetToBase,
  eqAsset,
  type Asset,
  AssetType,
  CryptoAmount,
  type TokenAsset, baseToAsset
} from '@xchainjs/xchain-util';
import { ThorchainAMM } from '@xchainjs/xchain-thorchain-amm';
import type { Wallet } from '@xchainjs/xchain-wallet';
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
import { depositToSecuredAsset, estimateSecuredAssetDeposit, getHaltedChainError } from '~/util/securedAssets';

const walletStore = useWalletStore();
const transferStore = useTransferStore();
const { t } = useI18n();
const toast = useToast();

const { inputDepositAsset } = storeToRefs(transferStore);
const thorchainStatusStore = useThorchainStatusStore();
const { isPaused } = storeToRefs(thorchainStatusStore);
const { getAssetsForDepositToTradingAccountFromBalance, getParsedAllBalances, getAddressForChain, getAddressForAsset } = storeToRefs(walletStore);

const isLoading = ref(false);
const isConfirmPasswordModalOpen = ref(false);
const isQrCodeModalOpened = ref(false);
const isTypeInfoModalOpened = ref(false);
const inputAsset = ref(getAssetsForDepositToTradingAccountFromBalance?.value?.[0]) as Ref<Asset | TokenAsset>;
const inputAmount = ref(0);
const destinationAddress = ref(getAddressForChain.value('THOR'));
const targetType = ref<AssetType.TRADE | AssetType.SECURED>(AssetType.SECURED);

const txHash = ref(null as null | string);
const txUrl = ref('');

const isEstimationFine = ref(false);

// *** ERROR VARS ***
const txError = ref(null as null | string);
const addressError = ref(null as null | string);
// *** END ERROR VARS ***

const targetTypeOptions = computed(() => [{
  value: AssetType.TRADE,
  label: t('tradeAsset'),
  description: t('tradeAssetDescription')
}, {
  value: AssetType.SECURED,
  label: t('securedAsset'),
  description: t('securedAssetDescription')
}]);

useAssetFromWallet(inputDepositAsset, isLoading, (asset) => {
  inputAsset.value = asset;
  inputAmount.value = 0;
  txError.value = null;
});

// the estimate is valid only for the values it was made for
watch([inputAsset, inputAmount, destinationAddress, targetType], () => {
  isEstimationFine.value = false;
});

const depositAction = computed(() => targetType.value === AssetType.SECURED ? 'securedDeposit' : 'tradeDeposit');
const isDepositPaused = computed(() => isPaused.value(depositAction.value, inputAsset.value));

const isEstimateButtonDisabled = computed(() => {
  return !(inputAmount.value > 0 && inputAsset.value && !isLoading.value && !isDepositPaused.value);
});

const isDepositButtonDisabled = computed(() => {
  return !(inputAmount.value > 0 && inputAsset.value && !isLoading.value && isEstimationFine.value && !isDepositPaused.value);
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
      const feesWithRates = await getFeesWithRatesForAsset(inputAsset.value, getAddressForAsset.value(inputAsset.value), `${targetType.value === AssetType.SECURED ? 'SECURE' : 'TRADE'}+:${destinationAddress.value}`);
      const fastestFeeWithOverhead = baseToAsset(feesWithRates.fees.fastest.times(1.5)); // TODO - store it in separate store and refresh in background but value here should be taken from store
      // eslint-disable-next-line no-console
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

async function estimateDeposit(params: { amount: CryptoAmount<Asset | TokenAsset>, address: string }) {
  if (targetType.value === AssetType.SECURED) {
    return estimateSecuredAssetDeposit(params);
  }
  const haltedChainError = getHaltedChainError(await thorchainQuery.getChainInboundDetails(params.amount.asset.chain));
  if (haltedChainError) {
    return { allowed: false, errors: [haltedChainError] };
  }
  return new ThorchainAMM(thorchainQuery).estimateAddToTradeAccount(params);
}

async function estimateDepositAsset() {
  txError.value = null;
  isLoading.value = true;
  try {
    const inputDecimals = await getDecimalsForAsset(inputAsset.value);
    const inputBaseAmount = assetToBase(assetAmount(inputAmount.value, inputDecimals));

    const estimation = await estimateDeposit({
      amount: new CryptoAmount(inputBaseAmount, inputAsset.value),
      address: destinationAddress.value
    });
    // eslint-disable-next-line no-console
    console.log('estimateDeposit', estimation);
    isEstimationFine.value = estimation.allowed;
    if (!estimation.allowed) {
      throw new Error(estimation.errors.join(', '));
    }
  } catch (err: Error | any) {
    txError.value = err.message;
  } finally {
    isConfirmPasswordModalOpen.value = false;
    isLoading.value = false;
  }
}

// the library does not check if trade deposits are paused, and sent coins would come back only as a refund without fees
async function depositToTradeAccount(wallet: Wallet, params: { amount: CryptoAmount<Asset | TokenAsset>, address: string }) {
  await thorchainStatusStore.fetchStatus({ force: true });
  if (thorchainStatusStore.hasFailed) {
    throw new Error(t('thorchainStatus.checkFailed'));
  }
  if (isPaused.value('tradeDeposit', params.amount.asset)) {
    throw new Error(t('thorchainStatus.alerts.deposit.title', { ticker: params.amount.asset.ticker }));
  }
  return new ThorchainAMM(thorchainQuery, wallet).addToTradeAccount(params);
}

async function depositAsset(seed: string) {
  txError.value = null;
  isLoading.value = true;
  try {
    const inputDecimals = await getDecimalsForAsset(inputAsset.value);
    const inputBaseAmount = assetToBase(assetAmount(inputAmount.value, inputDecimals));
    const mainnetWallet = await getWalletWithSeed(seed, [getChainForAsset(inputAsset.value)]);
    const params = {
      amount: new CryptoAmount(inputBaseAmount, inputAsset.value),
      address: destinationAddress.value
    };

    const depositResult = targetType.value === AssetType.SECURED
      ? await depositToSecuredAsset(mainnetWallet, params)
      : await depositToTradeAccount(mainnetWallet, params);
    // eslint-disable-next-line no-console
    console.log('depositResult', depositResult);
    txUrl.value = depositResult.url;
    txHash.value = depositResult.hash;
    inputAmount.value = 0;
    toast.add({ title: t('successSent'), color: 'success' });
  } catch (err: Error | any) {
    txError.value = err.message;
  } finally {
    isConfirmPasswordModalOpen.value = false;
    isLoading.value = false;
    await walletStore.purgeClient(getChainForAsset(inputAsset.value));
  }
}
</script>

<template>
  <UCard>
    <div class="flex flex-col sm:flex-row gap-2">
      <UInput
        v-model.lazy.number="inputAmount"
        type="text"
        pattern="\d+"
        size="xl"
        min="0"
        class="flex-1"
        autocomplete="off"
        @input="filterNumber"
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
      <AssetInputMenu v-model="inputAsset" size="xl" class="flex-1" :option-assets="getAssetsForDepositToTradingAccountFromBalance" :balances="getParsedAllBalances" />
    </div>
    <!--    <small class="text-red-600">Raz dwa trzy cztery</small>-->
  </UCard>
  <UCard>
    <UFormField :label="$t('depositTargetType')">
      <template #hint>
        <UButton
          color="primary"
          variant="link"
          size="sm"
          class="p-0"
          icon="i-heroicons-information-circle"
          :label="$t('assetTypeInfo.question')"
          :disabled="!inputAsset"
          @click="isTypeInfoModalOpened = true"
        />
      </template>
      <URadioGroup v-model="targetType" :items="targetTypeOptions" variant="card" :disabled="isLoading" />
    </UFormField>
    <PausedActionAlert v-if="inputAsset" :action="depositAction" :asset="inputAsset" class="mt-4" />
  </UCard>
  <UCard>
    <UFormField :error="addressError" :description="$t(targetType === AssetType.SECURED ? 'depositSecuredAssetAddressDescription' : 'depositAssetAddressDescription')">
      <UInput
        v-model.lazy="destinationAddress"
        type="text"
        size="xl"
        autocomplete="off"
        class="w-full"
        :placeholder="$t('destinationAddress')"
      >
        <template #trailing>
          <UButton
            color="neutral"
            variant="link"
            icon="i-heroicons-qr-code"
            size="xs"
            @click="isQrCodeModalOpened = true"
          />
        </template>
      </UInput>
    </UFormField>
    <UFormField class="pt-4">
      <UButton
        v-if="!isEstimationFine"
        color="info"
        size="xl"
        :disabled="isEstimateButtonDisabled"
        :loading="isLoading"
        @click="estimateDepositAsset()"
      >
        {{ $t('estimateDeposit') }}
      </UButton>
      <UButton
        v-else
        color="primary"
        size="xl"
        :disabled="isDepositButtonDisabled"
        :loading="isLoading"
        @click="isConfirmPasswordModalOpen = true"
      >
        {{ $t(targetType === AssetType.SECURED ? 'depositToSecuredAsset' : 'depositToTradeAccount') }}
      </UButton>
    </UFormField>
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
    color="error"
    variant="outline"
    title="Transfer errors"
    :description="txError"
  />
  <ConfirmKeystorePassword v-model:is-open="isConfirmPasswordModalOpen" v-model:is-loading="isLoading" @confirm="depositAsset" />
  <LazyModalsAssetTypeInfo v-if="isTypeInfoModalOpened" v-model:is-open="isTypeInfoModalOpened" :asset="inputAsset" />
  <template v-if="isQrCodeModalOpened">
    <LazyModalsScanQr v-model:is-open="isQrCodeModalOpened" @qr-scanned="address => destinationAddress = address" />
  </template>
</template>

<style scoped>

</style>