<script setup lang="ts">
// Shown in the menu only when something paused on THORChain concerns the user: everybody or chains used in the wallet
const { status, isPaused, pausedChains } = storeToRefs(useThorchainStatusStore());
const { chainsToShow, thorBalances } = storeToRefs(useWalletStore());

const usedChains = computed(() => new Set([...chainsToShow.value, ...thorBalances.value.map(({ asset }) => asset.chain)]));
const icon = computed(() => {
  if (isPaused.value('swap')) {
    return { name: 'i-heroicons-x-circle-solid', class: 'text-error', label: 'thorchainStatus.short.stopped' };
  }
  if (status.value?.network.length || pausedChains.value.some(({ chain }) => usedChains.value.has(chain))) {
    return { name: 'i-heroicons-pause-circle-solid', class: 'text-warning', label: 'thorchainStatus.short.paused' };
  }
  return null;
});
</script>

<template>
  <UIcon v-if="icon" :name="icon.name" class="size-5" :class="icon.class" role="img" :aria-label="$t(icon.label)" :title="$t(icon.label)" />
</template>
