<script setup lang="ts">
definePageMeta({
  middleware: 'auth',
  layout: 'dashboard'
});
</script>

<template>
  <UDashboardPage>
    <UDashboardPanel grow>
      <UDashboardNavbar :title="$t('withdrawTradeToken')" />
      <UContainer class="overflow-auto">
        <UPage>
          <UPageBody>
            <WithdrawTradeAssetForm />
          </UPageBody>
        </UPage>
      </UContainer>
    </UDashboardPanel>
  </UDashboardPage>
</template>

<style scoped>

</style>