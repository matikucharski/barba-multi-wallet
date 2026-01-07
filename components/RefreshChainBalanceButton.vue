<script setup lang="ts">
const walletStore = useWalletStore();
const { getLoadingChainBalance } = storeToRefs(walletStore);

interface Props {
  chain: string
}
defineProps<Props>();
</script>

<template>
  <UButton
    :icon="getLoadingChainBalance(chain) ? '' : 'i-heroicons-arrow-path-16-solid'"
    size="sm"
    :loading="getLoadingChainBalance(chain)"
    color="gray"
    square
    variant="solid"
    :title="$t('refresh')"
    @click="walletStore.fetchChainBalance(chain)"
  />
</template>

<style scoped>

</style>