<script setup lang="ts">
import { AssetType } from '@xchainjs/xchain-util';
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
  <UButton :icon="isLoading ? '' : 'i-heroicons-arrow-path-16-solid'" :loading="isLoading" class="mb-4" @click="fetchTransactions">
    Fetch transactions
  </UButton>
  <div v-for="transaction in getParsedTransactions" :key="transaction.txId" class="py-0.5 flex justify-between items-center">
    <UDashboardCard
      :description="transaction.amountIn"
      class="flex-1"
    >
      <template #title>
        {{ transaction.assetIn.ticker }}
        <UBadge v-if="transaction.assetIn && transaction.assetIn.type === AssetType.SYNTH" color="sky" variant="soft" size="xs">
          synth
        </UBadge>
        <UBadge v-if="transaction.assetIn && transaction.assetIn.type === AssetType.TRADE" color="primary" variant="soft" size="xs">
          trade
        </UBadge>
      </template>
      <template #icon>
        <UAvatar
          :src="coinLogoMap[transaction.assetIn.ticker]"
          :alt="transaction.assetIn.chain"
          size="xs"
        />
      </template>
    </UDashboardCard>
    <div class="flex-[0.25] text-center">
      <UButton
        icon="i-heroicons-arrows-right-left-16-solid"
        orientation="vertical"
        variant="outline"
        :to="'https://runescan.io/tx/' + transaction.txId"
        :ui="transaction.status === 'pending' ? { icon: { base: 'animate-spin' } } : {}"
        :color="transaction.status === 'pending' ? 'yellow' : 'primary'"
        external="true"
        target="_blank"
      />
    </div>
    <UDashboardCard
      :description="transaction.amountOut ?? 'pending swap...'"
      class="flex-1"
    >
      <template #title>
        {{ transaction.assetOut.ticker }}
        <UBadge v-if="transaction.assetOut && transaction.assetOut.type === AssetType.SYNTH" color="sky" variant="soft" size="xs">
          synth
        </UBadge>
        <UBadge v-if="transaction.assetOut && transaction.assetOut.type === AssetType.TRADE" color="primary" variant="soft" size="xs">
          trade
        </UBadge>
      </template>
      <template #icon>
        <UAvatar
          :src="coinLogoMap[transaction.assetOut.ticker]"
          :alt="transaction.assetOut.chain"
          size="xs"
        />
      </template>
    </UDashboardCard>
    <!--    <p> STATUS: {{ transaction.status }}</p>
    <p> ASSET IN: {{ transaction.assetIn.ticker }}</p>
    <p> AMOUNT IN: {{ transaction.amountIn }}</p>
    <p> ASSET OUT: {{ transaction.assetOut.ticker }}</p>
    <p> AMOUNT OUT: {{ transaction.amountOut }}</p>
    <p> DATE: {{ transaction.createdAt }}</p>
    <UDivider type="solid" />-->
  </div>
</template>

<style scoped>

</style>