<script setup lang="ts">
definePageMeta({
  middleware: 'auth',
  layout: 'dashboard'
});

</script>

<template>
  <UDashboardPanel id="swap">
    <template #header>
      <UDashboardNavbar :title="$t('swap')" />
    </template>
    <template #body>
      <div class="w-full max-w-2xl mx-auto flex flex-col gap-4">
        <SwapForm />
      </div>
    </template>
  </UDashboardPanel>
</template>

<style scoped>

</style>