<script setup lang="ts">
import {
  type AnyAsset,
  type Asset,
  AssetType,
  type BaseAmount,
  type Chain, type TokenAsset,
  type TradeAsset
} from '@xchainjs/xchain-util';
import { coinLogoMap } from '~/util/fileUtils';
import { chainFullNameMap, getChainAsset } from '~/util';
import { useTransferStore } from '~/stores/transfer';
import { useSwapStore } from '~/stores/swap';
import { useAppStore } from '~/stores/appStore';

const isSidebarOpen = defineModel('isSidebarOpen', { required: true }) as Ref<boolean>;
// const { t } = useI18n();
const walletStore = useWalletStore();
const transferStore = useTransferStore();
const swapStore = useSwapStore();
const appStore = useAppStore();
const localePath = useLocalePath();

const { chainsToShow, getParsedChainBalance, isLoadingBalances } = storeToRefs(walletStore);
const { isQrCodeLoading } = storeToRefs(appStore);

interface AssetListParsedBalance {
  assetString: string;
  asset: AnyAsset;
  amount: number;
  amountRaw: BaseAmount;
  type: AssetType;
}

const isReceiveModalOpened = ref(false);
const selectedReceiveAsset = ref(null) as Ref<AnyAsset | null>;

function sendAction() {
  isSidebarOpen.value = false;
  navigateTo(localePath('send'));
}
function depositAction(asset: Asset | TokenAsset) {
  isSidebarOpen.value = false;
  transferStore.$patch({ inputDepositAsset: asset });
  navigateTo(localePath('deposit'));
}
function withdrawAction(asset: TradeAsset) {
  isSidebarOpen.value = false;
  transferStore.$patch({ inputAsset: asset });
  navigateTo(localePath('withdraw'));
}
function receiveAction(asset: AnyAsset) {
  isQrCodeLoading.value = true;
  isReceiveModalOpened.value = true;
  selectedReceiveAsset.value = asset;
}
function swapAction(asset: AnyAsset) {
  isSidebarOpen.value = false;
  swapStore.$patch({ swapInputAsset: asset });
  navigateTo(localePath('swap'));
}

function balanceToTable(chain: Chain): AssetListParsedBalance[] {
  return getParsedChainBalance.value(chain).map((pb) => {
    return {
      assetString: pb.assetStringShort,
      asset: pb.asset,
      amount: pb.amount,
      amountRaw: pb.amountRaw,
      type: pb.assetType
    };
  });
}
</script>

<template>
  <div v-if="isLoadingBalances" class="flex items-center space-x-4">
    <USkeleton class="h-12 w-12" :ui="{ rounded: 'rounded-full' }" />
    <div class="space-y-2">
      <USkeleton class="h-4 w-[250px]" />
      <USkeleton class="h-4 w-[200px]" />
    </div>
  </div>
  <UDashboardPanel v-else grow>
    <UDashboardPanelContent>
      <template
        v-for="chain in chainsToShow"
        :key="chain"
      >
        <UDashboardSection :title="chainFullNameMap[chain]" :ui="{wrapper: 'divide-y divide-gray-200 dark:divide-gray-800 space-y-6 *:pt-6 first:*:pt-2 first:*:pt-0 my-3'}">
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
              color="gray"
              square
              variant="solid"
              :ui="isQrCodeLoading ? { icon: { base: 'animate-spin' } } : {}"
              @click="receiveAction(getChainAsset(chain))"
            />
            <RefreshChainBalanceButton :chain="chain" />
          </template>
        </UDashboardSection>
  
        <UDashboardCard
          v-for="asset in balanceToTable(chain)"
          :key="asset.assetString"
          :description="asset.amount.toFixed(asset.amountRaw.decimal)"
          :links="[{ label: 'Learn more', color: 'gray', trailingIcon: 'i-heroicons-arrow-right-20-solid' }]"
        >
          <template #title>
            {{ asset.assetString }}
            <UBadge v-if="asset && asset.type === AssetType.SYNTH" color="sky" variant="soft" size="xs">
              synth
            </UBadge>
            <UBadge v-if="asset && asset.type === AssetType.TRADE" color="primary" variant="soft" size="xs">
              trade
            </UBadge>
          </template>
          <template #icon>
            <UAvatar
              :src="coinLogoMap[asset.asset.ticker]"
              :alt="chain"
              size="xs"
            />
          </template>
          <template #links>
            <UTooltip v-if="asset && asset.type !== AssetType.TRADE" :text="$t('send')">
              <UButton color="gray" variant="ghost" icon="i-heroicons-arrow-right-circle-20-solid" @click="sendAction" />
            </UTooltip>
            <UTooltip v-if="asset && asset.type !== AssetType.TRADE" :text="$t('receive')">
              <UButton color="gray" variant="ghost" icon="i-heroicons-arrow-left-circle-20-solid" @click="receiveAction(asset.asset)" />
            </UTooltip>
            <UTooltip :text="$t('swap')">
              <UButton color="gray" variant="ghost" icon="i-heroicons-arrows-right-left-20-solid" @click="swapAction(asset.asset)" />
            </UTooltip>
            <UTooltip v-if="asset && asset.type === AssetType.TRADE" :text="$t('withdrawTradingAsset')">
              <UButton color="gray" variant="ghost" icon="i-heroicons-arrow-up-on-square-20-solid" @click="withdrawAction(asset.asset as TradeAsset)" />
            </UTooltip>
            <UTooltip v-if="asset && asset.assetString !== 'THOR.RUNE' && asset.type === AssetType.NATIVE" :text="$t('depositTradingAsset')">
              <UButton color="gray" variant="ghost" icon="i-heroicons-arrow-down-on-square-20-solid" @click="depositAction(asset.asset as Asset | TokenAsset)" />
            </UTooltip>
          </template>
        </UDashboardCard>
      </template>
    </UDashboardPanelContent>
  </UDashboardPanel>
  <template v-if="isReceiveModalOpened">
    <LazyModalsReceiveCrypto v-model:is-open="isReceiveModalOpened" :asset="selectedReceiveAsset" />
  </template>
</template>

<style scoped>

</style>