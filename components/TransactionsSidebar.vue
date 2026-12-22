<script setup lang="ts">
const isSidebarOpen = defineModel('isSidebarOpen', { required: true }) as Ref<boolean>;
const transactionsStore = useTransactionsStore();
const { isLoading } = storeToRefs(transactionsStore);
</script>

<template>
  <USlideover v-model:open="isSidebarOpen" :ui="{ content: 'sm:max-w-2xl' }">
    <template #title>
      <span class="align-middle">{{ $t('transactions') }}</span>
      <UButton
        icon="i-heroicons-arrow-path-16-solid"
        size="xs"
        :loading="isLoading"
        color="neutral"
        square
        variant="ghost"
        :title="$t('refresh')"
        :aria-label="$t('refresh')"
        @click="transactionsStore.loadTransactions()"
      />
    </template>
    <template #body>
      <TransactionsList />
    </template>
  </USlideover>
</template>
