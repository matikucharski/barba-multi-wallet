<script setup lang="ts">
definePageMeta({
  middleware: 'auth',
  layout: 'dashboard'
});
</script>

<template>
  <UDashboardPage>
    <UDashboardPanel grow>
      <UDashboardNavbar :title="$t('depositTradeToken')" />
      <UContainer class="overflow-auto">
        <UPage>
          <UPageBody>
            <DepositTradeAssetForm />
          </UPageBody>
        </UPage>
      </UContainer>
    </UDashboardPanel>
  </UDashboardPage>
</template>

<style scoped>

</style>