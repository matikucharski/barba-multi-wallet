<script setup lang="ts">
// import type { Balance } from '@xchainjs/xchain-client';
import { type AnyAsset, eqAsset } from '@xchainjs/xchain-util';
import type { ParsedBalance } from '~/types';
import { coinLogoMap } from '~/util/fileUtils';

interface Props {
  modelValue?: AnyAsset
  optionAssets: AnyAsset[],
  balances: ParsedBalance[],
  /** Assets which can not be swapped now are greyed out, with the reason */
  isForSwap?: boolean
}
defineOptions({ inheritAttrs: false });
const props = defineProps<Props>();
const emit = defineEmits(['update:modelValue']);
const { t } = useI18n();
const { isPoolInactive } = storeToRefs(usePoolsStore());
const { isPaused } = storeToRefs(useThorchainStatusStore());

// Select items wrap the asset: asset objects have their own `type` field which collides with select item `type`
interface AssetItem {
  label: string
  ticker: string
  symbol: string
  chain: string
  asset: AnyAsset
  disabled: boolean
  /** Why it is disabled */
  reason?: string
}

function getDisabledReason(asset: AnyAsset) {
  if (isPoolInactive.value(asset)) {
    return t('inactivePool.short');
  }
  return isPaused.value('swap', asset) ? t('thorchainStatus.short.swap') : undefined;
}

function toItem(asset: AnyAsset): AssetItem {
  const reason = props.isForSwap ? getDisabledReason(asset) : undefined;
  return {
    label: `${asset.chain}.${asset.ticker}`,
    ticker: asset.ticker,
    symbol: asset.symbol,
    chain: asset.chain,
    asset,
    disabled: !!reason,
    reason
  };
}

const items = computed(() => props.optionAssets.map(toItem));
const selectedItem = computed(() => {
  if (!props.modelValue) {
    return undefined;
  }
  return items.value.find(item => eqAsset(item.asset, props.modelValue)) ?? toItem(props.modelValue);
});

function findBalance(asset: AnyAsset) {
  return props.balances.find(bal => eqAsset(asset, bal.asset));
}
</script>

<template>
  <div class="relative" :class="$attrs.class">
    <USelectMenu
      v-bind="{ ...$attrs, class: undefined }"
      class="w-full"
      :model-value="selectedItem"
      :items="items"
      selected-icon="i-heroicons-check-circle-solid"
      :placeholder="$t('selectAsset')"
      :filter-fields="['ticker', 'symbol', 'chain']"
      @update:model-value="(val: AssetItem) => { emit('update:modelValue', val.asset) }"
    >
      <template v-if="props.modelValue" #default>
        <UAvatar :src="coinLogoMap[props.modelValue.ticker]" :alt="`${props.modelValue?.chain} ${props.modelValue?.ticker}`" size="xs" class="mx-0" />
        <span class="truncate">{{ props.modelValue.chain }}.{{ props.modelValue.ticker }}</span>

        <AssetTypeBadge :type="props.modelValue.type" />
      </template>
      <template #item="{ item }">
        <UAvatar :src="coinLogoMap[item.asset.ticker]" :alt="`${item.asset.chain} ${item.asset.ticker}`" size="xs" class="mx-0" :class="{ 'grayscale opacity-50': item.disabled }" />
        <span class="flex min-w-0 flex-col">
          <span class="flex min-w-0 items-center gap-2" :class="{ 'text-dimmed': item.disabled }">
            <span class="truncate">{{ item.asset.chain }}.{{ item.asset.ticker }}</span>
            <small class="truncate">{{ findBalance(item.asset)?.amount }}</small>
            <AssetTypeBadge :type="item.asset.type" />
          </span>
          <small v-if="item.reason" class="text-muted">{{ item.reason }}</small>
        </span>
      </template>
      <template #empty>
        No assets
      </template>
    </USelectMenu>
    <!-- the select is a button, so the info button can not be placed inside of it -->
    <div class="absolute inset-y-0 end-9 flex items-center">
      <AssetTypeInfoButton :asset="props.modelValue" />
    </div>
  </div>
</template>

<style scoped>

</style>