<script setup lang="ts">
definePageMeta({
  middleware: 'auth',
  layout: 'dashboard'
});
</script>

<template>
  <UDashboardPanel id="deposit">
    <template #header>
      <UDashboardNavbar :title="$t('depositAsset')" />
    </template>
    <template #body>
      <div class="w-full max-w-2xl mx-auto flex flex-col gap-4">
        <DepositAssetForm />
      </div>
    </template>
  </UDashboardPanel>
</template>

<style scoped>

</style>