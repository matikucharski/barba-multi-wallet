<script setup lang="ts">
import { type AnyAsset, AssetType, eqAsset } from '@xchainjs/xchain-util';
import { chainFullNameMap } from '~/util';
import { coinLogoMap } from '~/util/fileUtils';

const DOCS_URL = 'https://docs.thorchain.org/technical-documentation/thorchain-finance';

const isOpen = defineModel('isOpen', { required: true }) as Ref<boolean>;
interface Props {
  /** The explanation uses the name of this asset. Its type is highlighted when it is a trade or secured asset */
  asset: AnyAsset;
}
const props = defineProps<Props>();

const { t } = useI18n();
const { getParsedAllBalances } = storeToRefs(useWalletStore());

const texts = computed(() => ({
  ticker: props.asset.ticker,
  chain: chainFullNameMap[props.asset.chain] ?? props.asset.chain
}));
const ownedAmount = computed(() => getParsedAllBalances.value.find(balance => eqAsset(balance.asset, props.asset))?.amount);

const types = computed(() => [{
  type: AssetType.TRADE,
  title: t('tradeAsset'),
  icon: 'i-heroicons-book-open',
  description: t('assetTypeInfo.trade', texts.value),
  docsUrl: `${DOCS_URL}/trade-assets`
}, {
  type: AssetType.SECURED,
  title: t('securedAsset'),
  icon: 'i-heroicons-banknotes',
  description: t('assetTypeInfo.secured', texts.value),
  docsUrl: `${DOCS_URL}/secured-assets`
}]);

const goals = computed(() => [
  { label: t('assetTypeInfo.goalSwap', texts.value), possibleWith: [AssetType.TRADE, AssetType.SECURED] },
  { label: t('assetTypeInfo.goalWithdraw', texts.value), possibleWith: [AssetType.TRADE, AssetType.SECURED] },
  { label: t('assetTypeInfo.goalSend'), possibleWith: [AssetType.SECURED] },
  { label: t('assetTypeInfo.goalSwapToLayer1'), possibleWith: [AssetType.SECURED] },
  { label: t('assetTypeInfo.goalApps'), possibleWith: [AssetType.SECURED] }
]);
</script>

<template>
  <UModal v-model:open="isOpen" :description="$t('assetTypeInfo.description', texts)" :ui="{ wrapper: 'pe-8' }">
    <template #title>
      <span class="flex items-center gap-2">
        <UAvatar :src="coinLogoMap[asset.ticker]" :alt="asset.ticker" size="xs" />
        {{ $t('assetTypeInfo.title', texts) }}
      </span>
    </template>
    <template #body>
      <InactivePoolAlert :asset="asset" class="mb-4" />
      <div class="grid grid-cols-2 gap-3">
        <div
          v-for="item in types"
          :key="item.type"
          class="rounded-lg border p-3 text-sm"
          :class="item.type === asset.type ? 'border-primary bg-primary/10' : 'border-default'"
          :data-highlighted="item.type === asset.type || undefined"
        >
          <UIcon :name="item.icon" class="size-6 text-primary" />
          <p class="font-semibold text-highlighted">
            {{ item.title }}
          </p>
          <p v-if="item.type === asset.type && ownedAmount" class="text-xs text-primary">
            {{ $t('assetTypeInfo.owned', { amount: ownedAmount, ticker: asset.ticker }) }}
          </p>
          <p class="mt-1 text-muted">
            {{ item.description }}
          </p>
        </div>
      </div>

      <table class="mt-4 w-full text-sm">
        <thead>
          <tr>
            <th class="py-2 text-left font-semibold text-highlighted">
              {{ $t('assetTypeInfo.goals') }}
            </th>
            <th v-for="item in types" :key="item.type" class="w-18 py-2 font-normal">
              <AssetTypeBadge :type="item.type" />
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="goal in goals" :key="goal.label" class="border-t border-default">
            <th class="py-2 pe-2 text-left font-normal">
              {{ goal.label }}
            </th>
            <td v-for="item in types" :key="item.type" class="py-2 text-center">
              <UIcon v-if="goal.possibleWith.includes(item.type)" name="i-heroicons-check-circle-20-solid" class="size-5 align-middle text-success" />
              <UIcon v-else name="i-heroicons-x-mark-20-solid" class="size-5 align-middle text-dimmed" />
              <span class="sr-only">{{ $t(goal.possibleWith.includes(item.type) ? 'assetTypeInfo.yes' : 'assetTypeInfo.no') }}</span>
            </td>
          </tr>
        </tbody>
      </table>

      <UAlert
        class="mt-4"
        color="primary"
        variant="soft"
        icon="i-heroicons-light-bulb"
        :title="$t('assetTypeInfo.advice')"
        :description="$t('assetTypeInfo.convert')"
      />
      <p class="mt-4 text-xs text-muted">
        {{ $t('assetTypeInfo.risk', texts) }}
      </p>
      <p class="mt-2 text-xs text-muted">
        {{ $t('assetTypeInfo.learnMore') }}
        <template v-for="(item, index) in types" :key="item.type">
          <template v-if="index > 0">
            ·
          </template>
          <ULink :to="item.docsUrl" target="_blank" class="text-primary underline">
            {{ item.title }}
          </ULink>
        </template>
      </p>
    </template>
  </UModal>
</template>
