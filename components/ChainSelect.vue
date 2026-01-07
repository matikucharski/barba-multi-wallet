<script setup lang="ts">
import type { ModelRef } from 'vue';
import type { DetailedChain } from '~/types';
import { coinLogoMap } from '~/util/fileUtils';

interface Props {
  optionChains: DetailedChain[]
}
const props = defineProps<Props>();
const emit = defineEmits(['chainSelected']);
const selectedChain = defineModel('chain', { required: true }) as ModelRef<DetailedChain>;

</script>

<template>
  <USelectMenu
    :model-value="selectedChain"
    :options="props.optionChains"
    selected-icon="i-heroicons-check-circle-solid"
    option-attribute="ticker"
    :placeholder="$t('selectAsset')"
    searchable
    :search-attributes="['chainFullName', 'chain']"
    :ui-menu="{option: {size: 'text-small'}}"
    @update:model-value="(val)=>{selectedChain = val; emit('chainSelected', val.chain);}"
  >
    <template v-if="selectedChain" #label>
      <UAvatar v-if="selectedChain" :src="coinLogoMap[selectedChain.chain]" :alt="selectedChain?.chain" size="xs" class="mx-0" />
      <span class="truncate">{{ selectedChain.chainFullName }} {{ (selectedChain.chain) }}</span>
    </template>
    <template #option="{ option: chain } : { option: DetailedChain }">
      <UAvatar :src="coinLogoMap[chain.chain]" :alt="chain.chain" size="xs" class="mx-0" />
      <span class="truncate">{{ chain.chainFullName }} {{ (chain.chain) }}</span>
    </template>
    <template #empty>
      No chains available
    </template>
  </USelectMenu>
</template>

<style scoped>

</style>