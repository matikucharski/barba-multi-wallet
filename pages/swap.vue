<script setup lang="ts">
definePageMeta({
  middleware: 'auth',
  layout: 'dashboard'
});

</script>

<template>
  <UDashboardPage>
    <UDashboardPanel grow>
      <UDashboardNavbar :title="$t('swap')" />
      <UContainer class="overflow-auto">
        <UPage>
          <UPageBody>
            <SwapForm />
          </UPageBody>
        </UPage>
      </UContainer>
    </UDashboardPanel>
  </UDashboardPage>
</template>

<style scoped>

</style>