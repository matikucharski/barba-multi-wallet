<script setup lang="ts">
import { type AnyAsset, assetAmount, assetToBase, baseToAsset, eqAsset } from '@xchainjs/xchain-util';
import type { Ref } from 'vue';
import type { FeeOption } from '@xchainjs/xchain-client';
import type { InputEvent, ParsedBalance } from '~/types';
import { chainFullNameMap, getChainAssetForAsset, getChainForAsset, isAssetUTXOChain, isChainAsset } from '~/util';
import {
  getExplorerTxUrlForAsset, getFeeRatesForAsset, getFeesWithRatesForAsset,
  getTransferFeesForAsset,
  transfer,
  validateAddressForAsset
} from '~/util/walletUtils';
import ConfirmKeystorePassword from '~/components/modals/ConfirmKeystorePassword.vue';
import { AssetRuneNative } from '~/util/thorClient';
import { useTransferStore } from '~/stores/transfer';

const walletStore = useWalletStore();
const transferStore = useTransferStore();
const { t } = useI18n();
const toast = useToast();

const { getAssetsFromThorBalance, chainsToShow, getAssetsFromBalance, getParsedAllBalances, getAddressForAsset } = storeToRefs(walletStore);

const { inputSendAsset } = storeToRefs(transferStore);

const isQrCodeModalOpened = ref(false);
const isLoading = ref(false);
const isConfirmPasswordModalOpen = ref(false);
const inputAsset = ref(getAssetsFromThorBalance?.value?.[0]) as Ref<AnyAsset>;
const inputAmount = ref(0);
const destinationAddress = ref('');
const memo = ref('');
const transactionSpeed = ref('average') as Ref<FeeOption>;
const transactionFees = ref({
  average: 0,
  fast: 0,
  fastest: 0
});
const inputChain = ref({ chainFullName: 'Thorchain', chain: 'THOR' });
const txHash = ref(null as null | string);
const txUrl = ref('');

// *** ERROR VARS ***
const addressError = ref(null as null | string);
const transferError = ref(null as null | string);
// *** END ERROR VARS ***

const transactionSpeedOptions = computed(() => [{
  value: 'average',
  label: t('slow')
}, {
  value: 'fast',
  label: t('fast')
}, {
  value: 'fastest',
  label: t('fastest')
}]);

const chainOptions = computed(() => {
  return chainsToShow.value.map(chain => ({ chain, chainFullName: chainFullNameMap[chain] }));
});

function findBalance(asset: AnyAsset) {
  return getParsedAllBalances.value.find(bal => eqAsset(asset, bal.asset));
}
useAssetFromWallet(inputSendAsset, isLoading, (asset) => {
  if (findBalance(asset)) {
    const chain = getChainForAsset(asset);
    inputAsset.value = asset;
    inputAmount.value = 0;
    inputChain.value = { chain, chainFullName: chainFullNameMap[chain] };
  }
});
// TODO - make it work with subtracting potential fee for base assets
async function setMaxAmount() {
  // inputAmountError.value = false;
  if (!inputAsset.value) {
    inputAmount.value = 0;
  } else {
    const balance = findBalance(inputAsset.value) as ParsedBalance;
    if (isChainAsset(inputAsset.value)) {
      if (eqAsset(inputAsset.value, AssetRuneNative)) {
        inputAmount.value = balance.amount - 0.2 <= 0 ? 0 : balance.amount - 0.2; // for now make it hardcoded as a larger value for RUNE
      } else { // TODO - fix for other chains later
        const feesWithRates = await getFeesWithRatesForAsset(inputAsset.value, getAddressForAsset.value(inputAsset.value), memo.value); // TODO - store it in separate store and refresh in background but value here should be taken from store
        const maxMinusFee = balance.amountRaw.minus(feesWithRates.fees[transactionSpeed.value]);
        inputAmount.value = maxMinusFee.lte(0) ? 0 : baseToAsset(maxMinusFee).amount().toNumber();
      }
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

async function transferAsset(seed: string) {
  transferError.value = null;
  isLoading.value = true;
  let feeRates;
  try {
    if (isAssetUTXOChain(inputAsset.value)) {
      feeRates = await getFeeRatesForAsset(inputAsset.value);
    }
    txHash.value = await transfer(seed, inputAsset.value, destinationAddress.value, memo.value, assetToBase(assetAmount(inputAmount.value)), feeRates && feeRates[transactionSpeed.value]);
    // reset form values
    // inputAsset.value = null;
    destinationAddress.value = '';
    memo.value = '';
    inputAmount.value = 0;
    toast.add({ title: t('successSent'), color: 'success' });
  } catch (err: Error | any) {
    transferError.value = err.message;
  } finally {
    isConfirmPasswordModalOpen.value = false;
    isLoading.value = false;
  }
}
const isSendButtonDisabled = computed(() => {
  return !(inputAmount.value > 0 && inputAsset.value && destinationAddress.value && !addressError.value);
});

watchEffect(async () => {
  if (txHash.value) {
    txUrl.value = await getExplorerTxUrlForAsset(inputAsset.value, txHash.value);
  }
});

watchEffect(async () => {
  if (inputAsset.value) {
    let fees;
    if (isAssetUTXOChain(inputAsset.value)) {
      const feesWithRates = await getFeesWithRatesForAsset(inputAsset.value, getAddressForAsset.value(inputAsset.value), memo.value); // TODO - store in pinia store
      fees = feesWithRates.fees;
    } else {
      fees = await getTransferFeesForAsset(inputAsset.value);
    }
    transactionFees.value = {
      fast: baseToAsset(fees.fast).amount().toNumber(),
      fastest: baseToAsset(fees.fastest).amount().toNumber(),
      average: baseToAsset(fees.average).amount().toNumber()
    };
  }
});
// validate destination address
watchEffect(async () => {
  if (inputAsset.value && destinationAddress.value) {
    addressError.value = null;
    try {
      const isValid = await validateAddressForAsset(destinationAddress.value, inputAsset.value);

      if (!isValid) {
        addressError.value = 'Invalid address';
      }
    } catch (e) {
      addressError.value = 'Invalid address';
    }
  }
});
</script>

<template>
  <UCard>
    <ChainSelect v-model:chain="inputChain" :option-chains="chainOptions" />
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
      <AssetInputMenu v-model="inputAsset" size="xl" class="flex-1" :option-assets="getAssetsFromBalance(inputChain.chain)" :balances="getParsedAllBalances" />
    </div>
  <!--    <small class="text-red-600">Raz dwa trzy cztery</small>-->
  </UCard>
  <UCard>
    <UFormField :error="addressError" description="address">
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
    <UFormField class="pt-1">
      <UTextarea
        v-model.trim.lazy="memo"
        size="xl"
        class="w-full"
        :placeholder="$t('memo')"
      />
    </UFormField>
    <UFormField class="pt-1" description="Transaction speed">
      <URadioGroup v-model="transactionSpeed" :items="transactionSpeedOptions" />
    </UFormField>
  </UCard>
  <UCard>
    <div>
      <small>Transaction fee: {{ transactionFees[transactionSpeed] }} {{ inputAsset ? getChainAssetForAsset(inputAsset).ticker : '' }}</small>
    </div>
    <div>
      <small>Destination address: {{ destinationAddress }}</small>
    </div>
    <UButton color="primary" size="xl" :disabled="isSendButtonDisabled" @click="isConfirmPasswordModalOpen = true">
      {{ $t('send') }}
    </UButton>
  </UCard>
  <UCard v-if="txHash">
    Transaction hash:
    <UButton :to="txUrl" target="_blank" variant="link">
      {{ txHash }}
    </UButton>
  </UCard>

  <UAlert
    v-if="transferError"
    icon="i-heroicons-exclamation-triangle"
    color="error"
    variant="outline"
    title="Transfer errors"
    :description="transferError"
  />
  <ConfirmKeystorePassword v-model:is-open="isConfirmPasswordModalOpen" v-model:is-loading="isLoading" @confirm="transferAsset" />
  <template v-if="isQrCodeModalOpened">
    <LazyModalsScanQr v-model:is-open="isQrCodeModalOpened" @qr-scanned="address => destinationAddress = address" />
  </template>
</template>

<style scoped>

</style>