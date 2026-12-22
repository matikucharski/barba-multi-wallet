<script setup lang="ts">
import { coinLogoMap } from '~/util/fileUtils';

const isSidebarOpen = defineModel('isSidebarOpen', { required: true }) as Ref<boolean>;
const isLoading = ref(false);
const transactionsStore = useTransactionsStore();
const { getParsedTransactions } = storeToRefs(transactionsStore);

async function fetchTransactions() {
  isLoading.value = true;
  await transactionsStore.getTransactions();
  isLoading.value = false;
}
</script>

<template>
  <UButton icon="i-heroicons-arrow-path-16-solid" :loading="isLoading" class="mb-4" @click="fetchTransactions">
    Fetch transactions
  </UButton>
  <div v-for="transaction in getParsedTransactions" :key="transaction.txId" class="py-0.5 flex justify-between items-center gap-1">
    <AssetCard
      :description="transaction.amountIn"
      class="flex-1 min-w-0"
    >
      <template #title>
        {{ transaction.assetIn.ticker }}
        <AssetTypeBadge :type="transaction.assetIn.type" />
      </template>
      <template #icon>
        <UAvatar
          :src="coinLogoMap[transaction.assetIn.ticker]"
          :alt="transaction.assetIn.chain"
          size="xs"
        />
      </template>
    </AssetCard>
    <div class="flex-[0.25] text-center">
      <UButton
        icon="i-heroicons-arrows-right-left-16-solid"
        variant="outline"
        :to="'https://runescan.io/tx/' + transaction.txId"
        :ui="transaction.status === 'pending' ? { leadingIcon: 'animate-spin' } : {}"
        :color="transaction.status === 'pending' ? 'warning' : 'primary'"
        external
        target="_blank"
      />
    </div>
    <AssetCard
      :description="transaction.amountOut ?? 'pending swap...'"
      class="flex-1 min-w-0"
    >
      <template #title>
        {{ transaction.assetOut.ticker }}
        <AssetTypeBadge :type="transaction.assetOut.type" />
      </template>
      <template #icon>
        <UAvatar
          :src="coinLogoMap[transaction.assetOut.ticker]"
          :alt="transaction.assetOut.chain"
          size="xs"
        />
      </template>
    </AssetCard>
    <!--    <p> STATUS: {{ transaction.status }}</p>
    <p> ASSET IN: {{ transaction.assetIn.ticker }}</p>
    <p> AMOUNT IN: {{ transaction.amountIn }}</p>
    <p> ASSET OUT: {{ transaction.assetOut.ticker }}</p>
    <p> AMOUNT OUT: {{ transaction.amountOut }}</p>
    <p> DATE: {{ transaction.createdAt }}</p>
    <USeparator type="solid" />-->
  </div>
</template>

<style scoped>

</style>