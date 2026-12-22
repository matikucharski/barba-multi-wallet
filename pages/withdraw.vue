<script setup lang="ts">
definePageMeta({
  middleware: 'auth',
  layout: 'dashboard'
});
</script>

<template>
  <UDashboardPanel id="withdraw">
    <template #header>
      <UDashboardNavbar :title="$t('withdrawAsset')" />
    </template>
    <template #body>
      <div class="w-full max-w-2xl mx-auto flex flex-col gap-4">
        <WithdrawAssetForm />
      </div>
    </template>
  </UDashboardPanel>
</template>

<style scoped>

</style>