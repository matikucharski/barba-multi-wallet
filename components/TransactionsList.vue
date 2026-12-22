<script setup lang="ts">
import { transactionFilters } from '~/util/transactions';

const transactionsStore = useTransactionsStore();
const { transactions, filter, page, pageCount, hasNextPage, isLoading, hasError } = storeToRefs(transactionsStore);
const list = useTemplateRef<HTMLElement>('list');

async function changePage(newPage: number) {
  await transactionsStore.loadPage(newPage);
  list.value?.scrollIntoView({ block: 'start' });
}

onMounted(() => transactionsStore.loadTransactions());
</script>

<template>
  <div ref="list" class="flex flex-col gap-4 scroll-mt-6">
    <div class="flex flex-wrap gap-2" role="group" :aria-label="$t('transactionHistory.filter')">
      <UButton
        v-for="option in transactionFilters"
        :key="option"
        size="sm"
        :color="option === filter ? 'primary' : 'neutral'"
        :variant="option === filter ? 'solid' : 'subtle'"
        :aria-pressed="option === filter"
        @click="transactionsStore.loadTransactions(option)"
      >
        {{ $t(`transactionHistory.filters.${option}`) }}
      </UButton>
    </div>

    <UAlert
      v-if="hasError"
      color="error"
      variant="outline"
      icon="i-heroicons-exclamation-triangle"
      :title="$t('transactionHistory.error')"
      :actions="[{ label: $t('transactionHistory.retry'), color: 'neutral', variant: 'subtle', onClick: () => transactionsStore.loadTransactions() }]"
      data-test="transactions-error"
    />

    <ul v-if="transactions.length > 0" class="flex flex-col gap-2" :aria-busy="isLoading">
      <li v-for="transaction in transactions" :key="transaction.id">
        <TransactionItem :transaction="transaction" />
      </li>
    </ul>
    <div v-else-if="isLoading" class="flex flex-col gap-2" data-test="transactions-loading">
      <USkeleton v-for="index in 5" :key="index" class="h-17 w-full" />
    </div>
    <UEmpty v-else-if="!hasError" icon="i-heroicons-inbox" :title="$t(`transactionHistory.${filter === 'all' ? 'empty' : 'emptyFilter'}`)" />

    <nav v-if="page > 0 || hasNextPage" class="flex items-center justify-between gap-2" :aria-label="$t('transactionHistory.pages')">
      <UButton
        color="neutral"
        variant="subtle"
        icon="i-heroicons-chevron-left-20-solid"
        :disabled="page === 0 || isLoading"
        data-test="previous-page"
        @click="changePage(page - 1)"
      >
        {{ $t('transactionHistory.previous') }}
      </UButton>
      <span class="text-sm text-muted text-center" data-test="page">
        {{ pageCount ? $t('transactionHistory.pageOf', { page: page + 1, count: pageCount }) : $t('transactionHistory.page', { page: page + 1 }) }}
      </span>
      <UButton
        color="neutral"
        variant="subtle"
        trailing-icon="i-heroicons-chevron-right-20-solid"
        :disabled="!hasNextPage || isLoading"
        data-test="next-page"
        @click="changePage(page + 1)"
      >
        {{ $t('transactionHistory.next') }}
      </UButton>
    </nav>
  </div>
</template>
