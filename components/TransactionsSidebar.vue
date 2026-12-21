<script setup lang="ts">
const isSidebarOpen = defineModel('isSidebarOpen', { required: true }) as Ref<boolean>;
</script>

<template>
  <USlideover v-model:open="isSidebarOpen" :title="$t('transactions')" :ui="{ content: 'sm:max-w-2xl' }">
    <template #body>
      <TransactionsList v-model:is-sidebar-open="isSidebarOpen" />
    </template>
  </USlideover>
</template>

<style scoped>

</style>