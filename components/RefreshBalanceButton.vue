<script setup lang="ts">
const walletStore = useWalletStore();
const { isLoadingBalances } = storeToRefs(walletStore);

</script>

<template>
  <UButton
    icon="i-heroicons-arrow-path-16-solid"
    size="xs"
    :loading="isLoadingBalances"
    color="neutral"
    square
    variant="ghost"
    :title="$t('refresh')"
    @click="walletStore.fetchAllBalances()"
  />
</template>

<style scoped>

</style>