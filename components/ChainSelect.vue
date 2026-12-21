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
    :items="props.optionChains"
    selected-icon="i-heroicons-check-circle-solid"
    label-key="chainFullName"
    :placeholder="$t('selectAsset')"
    :filter-fields="['chainFullName', 'chain']"
    class="w-full mb-2"
    @update:model-value="(val: DetailedChain) => { selectedChain = val; emit('chainSelected', val.chain); }"
  >
    <template v-if="selectedChain" #default>
      <UAvatar :src="coinLogoMap[selectedChain.chain]" :alt="selectedChain?.chain" size="xs" class="mx-0" />
      <span class="truncate">{{ selectedChain.chainFullName }} {{ (selectedChain.chain) }}</span>
    </template>
    <template #item="{ item: chain }">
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