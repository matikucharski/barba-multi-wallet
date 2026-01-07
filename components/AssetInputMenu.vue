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

function findBalance(asset: AnyAsset) {
  return props.balances.find(bal => eqAsset(asset, bal.asset));
}
</script>

<template>
  <USelectMenu
    :model-value="props.modelValue"
    :options="props.optionAssets"
    selected-icon="i-heroicons-check-circle-solid"
    option-attribute="ticker"
    :placeholder="$t('selectAsset')"
    searchable
    :search-attributes="['ticker', 'symbol', 'chain']"
    :ui-menu="{option: {size: 'text-base'}}"
    @update:model-value="(val)=>{emit('update:modelValue', val)}"
  >
    <template v-if="props.modelValue" #label>
      <UAvatar v-if="props.modelValue" :src="coinLogoMap[props.modelValue.ticker]" :alt="`${props.modelValue?.chain} ${props.modelValue?.ticker}`" size="xs" class="mx-0" />
      <span class="truncate">{{ props.modelValue.chain }}.{{ props.modelValue.ticker }}</span>

      <UBadge v-if="props.modelValue.type === AssetType.SYNTH" color="sky" variant="soft" size="xs">
        synth
      </UBadge>
      <UBadge v-if="props.modelValue.type === AssetType.TRADE" color="primary" variant="soft" size="xs">
        trade
      </UBadge>
    </template>
    <template #option="{ option: asset } : { option: AnyAsset }">
      <UAvatar v-if="props.modelValue" :src="coinLogoMap[asset.ticker]" :alt="`${asset.chain} ${asset?.ticker}`" size="xs" class="mx-0" />
      <span class="truncate">{{ asset.chain }}.{{ asset.ticker }}</span>
      <small class="truncate">{{ findBalance(asset)?.amount }}</small>
      <UBadge v-if="asset.type === AssetType.SYNTH" color="sky" variant="soft" size="xs">
        synth
      </UBadge>
      <UBadge v-if="asset.type === AssetType.TRADE" color="primary" variant="soft" size="xs">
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