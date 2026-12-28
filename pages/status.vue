<script setup lang="ts">
definePageMeta({
  middleware: 'auth',
  layout: 'dashboard'
});

const statusStore = useThorchainStatusStore();
const { isLoading } = storeToRefs(statusStore);
</script>

<template>
  <UDashboardPanel id="status">
    <template #header>
      <UDashboardNavbar :title="$t('thorchainStatus.title')">
        <template #right>
          <UButton
            icon="i-heroicons-arrow-path-16-solid"
            color="neutral"
            variant="ghost"
            square
            :loading="isLoading"
            :title="$t('refresh')"
            @click="statusStore.fetchStatus({ force: true })"
          />
        </template>
      </UDashboardNavbar>
    </template>
    <template #body>
      <div class="w-full max-w-2xl mx-auto flex flex-col gap-4">
        <ThorchainStatus />
      </div>
    </template>
  </UDashboardPanel>
</template>
