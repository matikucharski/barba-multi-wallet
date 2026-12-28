<script setup lang="ts">

import type { Ref } from 'vue';
import {
  type AnyAsset,
  assetAmount,
  assetToBase,
  type BaseAmount,
  type CryptoAmount,
  eqAsset,
  isSecuredAsset,
  type SecuredAsset,
  SecuredCryptoAmount,
  type TradeAsset,
  TradeCryptoAmount
} from '@xchainjs/xchain-util';
import { ThorchainAMM } from '@xchainjs/xchain-thorchain-amm';
import { RUNE_DECIMAL } from '@xchainjs/xchain-thorchain';
import ConfirmKeystorePassword from '~/components/modals/ConfirmKeystorePassword.vue';
import type { InputEvent, ParsedBalance } from '~/types';
import { useTransferStore } from '~/stores/transfer';
import { ALL_INTEGRATED_CHAINS, getWalletWithSeed, validateAddressForChain } from '~/util/walletUtils';
import { thorchainQuery } from '~/api/thorchainMidgard';
import { estimateSecuredAssetWithdraw, withdrawFromSecuredAsset } from '~/util/securedAssets';

const walletStore = useWalletStore();
const transferStore = useTransferStore();
const { t } = useI18n();
const toast = useToast();

const { inputAsset: chosenAsset } = storeToRefs(transferStore);
const { isPaused } = storeToRefs(useThorchainStatusStore());
const { getTradeAssetsFromBalance, getSecuredAssetsFromBalance, getParsedAllBalances, getAddressForChain } = storeToRefs(walletStore);

const isLoading = ref(false);
const isConfirmPasswordModalOpen = ref(false);
const isQrCodeModalOpened = ref(false);
const withdrawableAssets = computed(() => [...getTradeAssetsFromBalance.value, ...getSecuredAssetsFromBalance.value]);
const inputAsset = ref(withdrawableAssets.value[0]) as Ref<TradeAsset | SecuredAsset>;
const inputAmount = ref(0);
const destinationAddress = ref('');

const txHash = ref(null as null | string);
const txUrl = ref('');

const isEstimationFine = ref(false);
const outboundFee = ref(null) as Ref<null | CryptoAmount>;

// *** ERROR VARS ***
const txError = ref(null as null | string);
const addressError = ref(null as null | string);
// *** END ERROR VARS ***

useAssetFromWallet(chosenAsset, isLoading, (asset) => {
  inputAsset.value = asset;
  inputAmount.value = 0;
  txError.value = null;
});

const withdrawAction = computed(() => isSecuredAsset(inputAsset.value) ? 'securedWithdraw' : 'tradeWithdraw');

// the estimate is valid only for the values it was made for
watch([inputAsset, inputAmount, destinationAddress], () => {
  isEstimationFine.value = false;
  outboundFee.value = null;
});

const isWithdrawPaused = computed(() => !!inputAsset.value && isPaused.value(withdrawAction.value, inputAsset.value));

const isEstimateButtonDisabled = computed(() => {
  return !(inputAmount.value > 0 && inputAsset.value && !isWithdrawPaused.value);
});

const isWithdrawButtonDisabled = computed(() => {
  return !(inputAmount.value > 0 && inputAsset.value && isEstimationFine.value && !isWithdrawPaused.value);
});

function findBalance(asset: AnyAsset) {
  return getParsedAllBalances.value.find(bal => eqAsset(asset, bal.asset));
}

// network fee is paid in RUNE, so the whole balance of trade or secured asset can be withdrawn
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

async function estimateWithdraw(asset: TradeAsset | SecuredAsset, amount: BaseAmount, address: string) {
  if (isSecuredAsset(asset)) {
    return estimateSecuredAssetWithdraw({ amount: new SecuredCryptoAmount(amount, asset), address });
  }
  const quote = await new ThorchainAMM(thorchainQuery).estimateWithdrawFromTradeAccount({ amount: new TradeCryptoAmount(amount, asset), address });
  return { ...quote, outboundFee: null };
}

async function estimateWithdrawAsset() {
  txError.value = null;
  isLoading.value = true;
  try {
    const inputBaseAmount = assetToBase(assetAmount(inputAmount.value, RUNE_DECIMAL));

    const estimation = await estimateWithdraw(inputAsset.value, inputBaseAmount, destinationAddress.value);
    // eslint-disable-next-line no-console
    console.log('estimateWithdraw', estimation);
    isEstimationFine.value = estimation.allowed;
    if (!estimation.allowed) {
      throw new Error(estimation.errors.join(', '));
    }
    outboundFee.value = estimation.outboundFee;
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
    const asset = inputAsset.value;
    const address = destinationAddress.value;

    const withdrawResult = isSecuredAsset(asset)
      ? await withdrawFromSecuredAsset(mainnetWallet, { amount: new SecuredCryptoAmount(inputBaseAmount, asset), address })
      : await new ThorchainAMM(thorchainQuery, mainnetWallet).withdrawFromTradeAccount({ amount: new TradeCryptoAmount(inputBaseAmount, asset), address });
    // eslint-disable-next-line no-console
    console.log('withdrawResult', withdrawResult);
    txUrl.value = withdrawResult.url;
    txHash.value = withdrawResult.hash;
    inputAmount.value = 0;
    toast.add({ title: t('successSent'), color: 'success' });
  } catch (err: Error | any) {
    txError.value = err.message;
  } finally {
    isConfirmPasswordModalOpen.value = false;
    isLoading.value = false;
    await walletStore.purgeClient('THOR');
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
      <AssetInputMenu v-model="inputAsset" size="xl" class="flex-1" :option-assets="withdrawableAssets" :balances="getParsedAllBalances" />
    </div>
    <!--    <small class="text-red-600">Raz dwa trzy cztery</small>-->
    <!-- a withdrawal is possible when only payouts are paused, but the coins would wait -->
    <PausedActionAlert v-if="inputAsset" :action="isWithdrawPaused ? withdrawAction : 'payout'" :asset="inputAsset" class="mt-3" />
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
    <small v-if="outboundFee">{{ $t('outboundFee') }}: ~{{ outboundFee.assetAmountFixedString() }} {{ outboundFee.asset.ticker }}</small>
    <UFormField class="pt-4">
      <UButton v-if="!isEstimationFine" color="info" size="xl" :disabled="isEstimateButtonDisabled" @click="estimateWithdrawAsset()">
        {{ $t('estimateWithdraw') }}
      </UButton>
      <UButton v-else color="primary" size="xl" :disabled="isWithdrawButtonDisabled" @click="isConfirmPasswordModalOpen = true">
        {{ $t('withdraw') }}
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
  <ConfirmKeystorePassword v-model:is-open="isConfirmPasswordModalOpen" v-model:is-loading="isLoading" @confirm="withdrawAsset" />
  <template v-if="isQrCodeModalOpened">
    <LazyModalsScanQr v-model:is-open="isQrCodeModalOpened" @qr-scanned="address => destinationAddress = address" />
  </template>
</template>

<style scoped>

</style>