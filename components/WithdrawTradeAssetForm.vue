<script setup lang="ts">

import type { Ref } from 'vue';
import { type AnyAsset, assetAmount, assetToBase, eqAsset, type TradeAsset, TradeCryptoAmount } from '@xchainjs/xchain-util';
import { ThorchainAMM } from '@xchainjs/xchain-thorchain-amm';
import { RUNE_DECIMAL } from '@xchainjs/xchain-thorchain';
import ConfirmKeystorePassword from '~/components/modals/ConfirmKeystorePassword.vue';
import type { InputEvent, ParsedBalance } from '~/types';
import { useTransferStore } from '~/stores/transfer';
import { ALL_INTEGRATED_CHAINS, getWalletWithSeed, validateAddressForChain } from '~/util/walletUtils';
import { thorchainQuery } from '~/api/thorchainMidgard';

const walletStore = useWalletStore();
const transferStore = useTransferStore();
const { t } = useI18n();
const toast = useToast();

const { inputAsset: defaultAsset } = storeToRefs(transferStore);
const { getTradeAssetsFromBalance, getParsedAllBalances, getAddressForChain } = storeToRefs(walletStore);

const isLoading = ref(false);
const isConfirmPasswordModalOpen = ref(false);
const isQrCodeModalOpened = ref(false);
const inputAsset = ref(defaultAsset.value || getTradeAssetsFromBalance?.value?.[0]) as Ref<TradeAsset>;
const inputAmount = ref(0);
const destinationAddress = ref('');

const txHash = ref(null as null | string);
const txUrl = ref('');

const isEstimationFine = ref(false);

// *** ERROR VARS ***
const txError = ref(null as null | string);
const addressError = ref(null as null | string);
// *** END ERROR VARS ***

const isEstimateButtonDisabled = computed(() => {
  return !(inputAmount.value > 0 && inputAsset.value);
});

const isWithdrawButtonDisabled = computed(() => {
  return !(inputAmount.value > 0 && inputAsset.value && isEstimationFine.value);
});

function findBalance(asset: AnyAsset) {
  return getParsedAllBalances.value.find(bal => eqAsset(asset, bal.asset));
}

// it is for trade assets only so it is just taking balance amount for each asset
function setMaxAmount() {
  if (!inputAsset.value) {
    inputAmount.value = 0;
  } else {
    const balance = findBalance(inputAsset.value) as ParsedBalance;
    inputAmount.value = balance.amount;
  }
}

function filterNumber(event: InputEvent) {
  const inputValue = event.target.value;
  if (/[^0-9.]/.test(inputValue)) {
    event.target.value = inputValue.replace(/[^0-9.]/g, '');
  }
}
watchEffect((_onCleanup) => {
  if (inputAsset.value) {
    destinationAddress.value = getAddressForChain.value(inputAsset.value.chain);
  }
});
// validate destination address
watchEffect(async () => {
  if (inputAsset.value && destinationAddress.value) {
    addressError.value = null;
    try {
      // let's first check if inputAsset.value.chain is on the list of available wallets
      if (!ALL_INTEGRATED_CHAINS.includes(inputAsset.value.chain)) {
        addressError.value = null;
        return true;
      }

      const isValid = await validateAddressForChain(destinationAddress.value, inputAsset.value.chain);

      if (!isValid) {
        addressError.value = 'Invalid address';
      }
    } catch (e) {
      addressError.value = 'Invalid address';
    }
  }
});

async function estimateWithdrawAsset() {
  txError.value = null;
  isLoading.value = true;
  try {
    const inputBaseAmount = assetToBase(assetAmount(inputAmount.value, RUNE_DECIMAL));
    const tAMM = new ThorchainAMM(thorchainQuery);

    const estimateWithdraw = await tAMM.estimateWithdrawFromTradeAccount({
      amount: new TradeCryptoAmount(inputBaseAmount, inputAsset.value),
      address: destinationAddress.value
    });
    // eslint-disable-next-line no-console
    console.log('estimateWithdraw', estimateWithdraw);
    isEstimationFine.value = estimateWithdraw.allowed;
    if (!estimateWithdraw.allowed) {
      throw new Error(estimateWithdraw.errors.join(','));
    }
  } catch (err: Error | any) {
    txError.value = err.message;
  } finally {
    isConfirmPasswordModalOpen.value = false;
    isLoading.value = false;
  }
}

async function withdrawAsset(seed: string) {
  txError.value = null;
  isLoading.value = true;
  try {
    const inputBaseAmount = assetToBase(assetAmount(inputAmount.value, RUNE_DECIMAL));
    const mainnetWallet = await getWalletWithSeed(seed, ['THOR']);
    const tAMM = new ThorchainAMM(thorchainQuery, mainnetWallet);

    const withdrawResult = await tAMM.withdrawFromTradeAccount({
      amount: new TradeCryptoAmount(inputBaseAmount, inputAsset.value),
      address: destinationAddress.value
    });
    // eslint-disable-next-line no-console
    console.log('withdrawResult', withdrawResult);
    txUrl.value = withdrawResult.url;
    txHash.value = withdrawResult.hash;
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
      <AssetInputMenu v-model="inputAsset" size="xl" class="flex-1" :option-assets="getTradeAssetsFromBalance" :balances="getParsedAllBalances" />
    </div>
    <!--    <small class="text-red-600">Raz dwa trzy cztery</small>-->
  </UCard>
  <UCard>
    <UFormGroup :error="addressError" description="address">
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
      <UButton v-if="!isEstimationFine" color="sky" size="xl" :disabled="isEstimateButtonDisabled" @click="estimateWithdrawAsset()">
        {{ $t('estimateWithdrawTradeAssetButtonLabel') }}
      </UButton>
      <UButton v-else color="primary" size="xl" :disabled="isWithdrawButtonDisabled" @click="isConfirmPasswordModalOpen = true">
        {{ $t('sendWithdrawTradeAssetTransactionButtonLabel') }}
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
  <ConfirmKeystorePassword v-model:is-open="isConfirmPasswordModalOpen" v-model:is-loading="isLoading" @confirm="withdrawAsset" />
  <template v-if="isQrCodeModalOpened">
    <LazyModalsScanQr v-model:is-open="isQrCodeModalOpened" @qr-scanned="address => destinationAddress = address" />
  </template>
</template>

<style scoped>

</style>