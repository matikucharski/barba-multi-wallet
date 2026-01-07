<script setup lang="ts">
const isSidebarOpen = defineModel('isSidebarOpen', { required: true }) as Ref<boolean>;
</script>

<template>
  <USlideover v-model="isSidebarOpen" :ui="{ width: 'w-screen max-w-2xl'}">
    <UCard class="flex flex-col flex-1" :ui="{ body: { base: 'flex-1 overflow-y-scroll' }, ring: '', divide: 'overflow-y-scroll divide-y divide-gray-100 dark:divide-gray-800' }">
      <template #header>
        <div class="flex items-center justify-between">
          <div>
            <h3 class="inline align-text-bottom text-base font-semibold leading-6 text-gray-900 dark:text-white">
              {{ $t('wallet') }}
            </h3>
            <RefreshBalanceButton />
          </div>

          <UButton color="gray" variant="ghost" icon="i-heroicons-x-mark-20-solid" class="-my-1" @click="isSidebarOpen = false" />
        </div>
      </template>

      <AssetsList v-model:is-sidebar-open="isSidebarOpen" />
    </UCard>
  </USlideover>
</template>

<style scoped>

</style>