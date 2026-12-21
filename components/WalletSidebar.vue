<script setup lang="ts">
const isSidebarOpen = defineModel('isSidebarOpen', { required: true }) as Ref<boolean>;
</script>

<template>
  <USlideover v-model:open="isSidebarOpen" :ui="{ content: 'sm:max-w-2xl' }">
    <template #title>
      <span class="align-middle">{{ $t('wallet') }}</span>
      <RefreshBalanceButton />
    </template>
    <template #body>
      <AssetsList v-model:is-sidebar-open="isSidebarOpen" />
    </template>
  </USlideover>
</template>

<style scoped>

</style>