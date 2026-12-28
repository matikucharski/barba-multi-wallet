<script setup lang="ts">
const walletStore = useWalletStore();
const poolsStore = usePoolsStore();
const { getLoadingChainBalance } = storeToRefs(walletStore);

interface Props {
  chain: string
}
const props = defineProps<Props>();

function refresh() {
  walletStore.fetchChainBalance(props.chain);
  poolsStore.fetchPools(); // USD prices
}
</script>

<template>
  <UButton
    icon="i-heroicons-arrow-path-16-solid"
    size="sm"
    :loading="getLoadingChainBalance(chain)"
    color="neutral"
    square
    variant="subtle"
    :title="$t('refresh')"
    @click="refresh"
  />
</template>

<style scoped>

</style>