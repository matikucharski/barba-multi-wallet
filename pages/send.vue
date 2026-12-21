<script setup lang="ts">
definePageMeta({
  middleware: 'auth',
  layout: 'dashboard'
});

</script>

<template>
  <UDashboardPanel id="send">
    <template #header>
      <UDashboardNavbar :title="$t('send')" />
    </template>
    <template #body>
      <div class="w-full max-w-2xl mx-auto flex flex-col gap-4">
        <SendForm />
      </div>
    </template>
  </UDashboardPanel>
</template>

<style scoped>

</style>