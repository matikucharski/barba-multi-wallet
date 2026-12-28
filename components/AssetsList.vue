<script setup lang="ts">
import {
  type AnyAsset,
  type Asset,
  assetToString,
  AssetType,
  type BaseAmount,
  type Chain,
  type SecuredAsset,
  type TokenAsset,
  type TradeAsset
} from '@xchainjs/xchain-util';
import { coinLogoMap } from '~/util/fileUtils';
import { chainFullNameMap, getChainAsset } from '~/util';
import { formatUsdPrice, formatUsdValue } from '~/util/usdFormat';
import { useTransferStore } from '~/stores/transfer';
import { useSwapStore } from '~/stores/swap';
import { useAppStore } from '~/stores/appStore';
import { usePoolsStore } from '~/stores/pools';

const isSidebarOpen = defineModel('isSidebarOpen', { required: true }) as Ref<boolean>;
const { locale } = useI18n();
const walletStore = useWalletStore();
const transferStore = useTransferStore();
const swapStore = useSwapStore();
const appStore = useAppStore();
const poolsStore = usePoolsStore();
const localePath = useLocalePath();

const { chainsToShow, getParsedChainBalance, isLoadingBalances } = storeToRefs(walletStore);
const { isQrCodeLoading } = storeToRefs(appStore);
const { getUsdPrice } = storeToRefs(poolsStore);
const { isPaused } = storeToRefs(useThorchainStatusStore());

interface AssetListParsedBalance {
  assetString: string;
  asset: AnyAsset;
  amount: number;
  amountRaw: BaseAmount;
  type: AssetType;
  /** Missing when the price is not known */
  usdPrice?: number;
}

const isReceiveModalOpened = ref(false);
const selectedReceiveAsset = ref(null) as Ref<AnyAsset | null>;

// Actions pass a copy of the asset, so an already opened form notices also the same asset chosen again.
// It has to be assigned: $patch would merge it into the previous asset instead of replacing it.
function sendAction(asset: AnyAsset) {
  isSidebarOpen.value = false;
  transferStore.inputSendAsset = { ...asset };
  navigateTo(localePath('send'));
}
function depositAction(asset: Asset | TokenAsset) {
  isSidebarOpen.value = false;
  transferStore.inputDepositAsset = { ...asset };
  navigateTo(localePath('deposit'));
}
function withdrawAction(asset: TradeAsset | SecuredAsset) {
  isSidebarOpen.value = false;
  transferStore.inputAsset = { ...asset };
  navigateTo(localePath('withdraw'));
}
function receiveAction(asset: AnyAsset) {
  isQrCodeLoading.value = true;
  isReceiveModalOpened.value = true;
  selectedReceiveAsset.value = asset;
}
function swapAction(asset: AnyAsset) {
  isSidebarOpen.value = false;
  swapStore.swapInputAsset = { ...asset };
  swapStore.sentSwap = null; // the user wants to make a new swap, so the form has to be shown
  navigateTo(localePath('swap'));
}

function balanceToTable(chain: Chain): AssetListParsedBalance[] {
  return getParsedChainBalance.value(chain).map((pb) => {
    return {
      assetString: pb.assetStringShort,
      asset: pb.asset,
      amount: pb.amount,
      amountRaw: pb.amountRaw,
      type: pb.assetType,
      usdPrice: getUsdPrice.value(pb.asset)
    };
  });
}
</script>

<template>
  <div v-if="isLoadingBalances" class="flex items-center space-x-4">
    <USkeleton class="h-12 w-12 rounded-full" />
    <div class="space-y-2">
      <USkeleton class="h-4 w-[250px]" />
      <USkeleton class="h-4 w-[200px]" />
    </div>
  </div>
  <div v-else class="flex flex-col gap-3">
    <template
      v-for="chain in chainsToShow"
      :key="chain"
    >
      <AppSection :title="chainFullNameMap[chain]" class="border-t border-default pt-4 mt-1 first:border-t-0 first:pt-0 first:mt-0">
        <template #icon>
          <UAvatar
            :src="coinLogoMap[chain]"
            :alt="chain"
            size="xs"
          />
        </template>
        <template #links>
          <UButton
            icon="i-heroicons-qr-code"
            size="sm"
            color="neutral"
            square
            variant="subtle"
            :ui="isQrCodeLoading ? { leadingIcon: 'animate-spin' } : {}"
            @click="receiveAction(getChainAsset(chain))"
          />
          <RefreshChainBalanceButton :chain="chain" />
        </template>
      </AppSection>

      <AssetCard
        v-for="asset in balanceToTable(chain)"
        :key="assetToString(asset.asset)"
        :description="asset.amount.toFixed(asset.amountRaw.decimal)"
      >
        <template #title>
          {{ asset.assetString }}
          <AssetTypeInfoButton :asset="asset.asset">
            <AssetTypeBadge :type="asset.type" />
          </AssetTypeInfoButton>
        </template>
        <template #icon>
          <UAvatar
            :src="coinLogoMap[asset.asset.ticker]"
            :alt="chain"
            size="xs"
          />
        </template>
        <template v-if="asset.usdPrice || isPaused('swap', asset.asset)" #details>
          <p v-if="asset.usdPrice" class="flex flex-wrap gap-x-2 text-sm">
            <span v-if="asset.amount > 0" class="font-medium" data-test="usd-value">{{ formatUsdValue(asset.amount * asset.usdPrice, locale) }}</span>
            <span class="text-muted" data-test="usd-price">{{ $t('usdPrice', { price: formatUsdPrice(asset.usdPrice, locale) }) }}</span>
          </p>
          <UBadge v-if="isPaused('swap', asset.asset)" color="warning" variant="soft" size="sm" icon="i-heroicons-pause-circle" class="mt-1" data-test="paused">
            {{ $t('thorchainStatus.short.swap') }}
          </UBadge>
        </template>
        <template #links>
          <UTooltip v-if="asset && asset.type !== AssetType.TRADE" :text="$t('send')">
            <UButton color="neutral" variant="ghost" icon="i-heroicons-arrow-right-circle-20-solid" @click="sendAction(asset.asset)" />
          </UTooltip>
          <UTooltip v-if="asset && asset.type !== AssetType.TRADE" :text="$t('receive')">
            <UButton color="neutral" variant="ghost" icon="i-heroicons-arrow-left-circle-20-solid" @click="receiveAction(asset.asset)" />
          </UTooltip>
          <UTooltip :text="$t('swap')">
            <UButton color="neutral" variant="ghost" icon="i-heroicons-arrows-right-left-20-solid" @click="swapAction(asset.asset)" />
          </UTooltip>
          <UTooltip v-if="asset && [AssetType.TRADE, AssetType.SECURED].includes(asset.type)" :text="$t('withdrawAsset')">
            <UButton color="neutral" variant="ghost" icon="i-heroicons-arrow-up-on-square-20-solid" @click="withdrawAction(asset.asset as TradeAsset | SecuredAsset)" />
          </UTooltip>
          <UTooltip v-if="asset && chain !== 'THOR' && asset.type === AssetType.NATIVE" :text="$t('depositAsset')">
            <UButton color="neutral" variant="ghost" icon="i-heroicons-arrow-down-on-square-20-solid" @click="depositAction(asset.asset as Asset | TokenAsset)" />
          </UTooltip>
        </template>
      </AssetCard>
    </template>
  </div>
  <template v-if="isReceiveModalOpened">
    <LazyModalsReceiveCrypto v-model:is-open="isReceiveModalOpened" :asset="selectedReceiveAsset" />
  </template>
</template>

<style scoped>

</style>