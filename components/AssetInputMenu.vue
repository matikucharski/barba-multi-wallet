<script setup lang="ts">
// import type { Balance } from '@xchainjs/xchain-client';
import { type AnyAsset, AssetType, eqAsset } from '@xchainjs/xchain-util';
import type { ParsedBalance } from '~/types';
import { coinLogoMap } from '~/util/fileUtils';

interface Props {
  modelValue?: AnyAsset
  optionAssets: AnyAsset[],
  balances: ParsedBalance[]
}
const props = defineProps<Props>();
const emit = defineEmits(['update:modelValue']);

// Select items wrap the asset: asset objects have their own `type` field which collides with select item `type`
interface AssetItem {
  label: string
  ticker: string
  symbol: string
  chain: string
  asset: AnyAsset
}

function toItem(asset: AnyAsset): AssetItem {
  return { label: `${asset.chain}.${asset.ticker}`, ticker: asset.ticker, symbol: asset.symbol, chain: asset.chain, asset };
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
  <USelectMenu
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

      <UBadge v-if="props.modelValue.type === AssetType.SYNTH" color="info" variant="soft" size="sm">
        synth
      </UBadge>
      <UBadge v-if="props.modelValue.type === AssetType.TRADE" color="primary" variant="soft" size="sm">
        trade
      </UBadge>
    </template>
    <template #item="{ item }">
      <UAvatar :src="coinLogoMap[item.asset.ticker]" :alt="`${item.asset.chain} ${item.asset.ticker}`" size="xs" class="mx-0" />
      <span class="truncate">{{ item.asset.chain }}.{{ item.asset.ticker }}</span>
      <small class="truncate">{{ findBalance(item.asset)?.amount }}</small>
      <UBadge v-if="item.asset.type === AssetType.SYNTH" color="info" variant="soft" size="sm">
        synth
      </UBadge>
      <UBadge v-if="item.asset.type === AssetType.TRADE" color="primary" variant="soft" size="sm">
        trade
      </UBadge>
    </template>
    <template #empty>
      No assets
    </template>
  </USelectMenu>
</template>

<style scoped>

</style>