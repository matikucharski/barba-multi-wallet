<script setup lang="ts">
definePageMeta({
  middleware: 'auth',
  layout: 'dashboard'
});

</script>

<template>
  <UDashboardPage>
    <UDashboardPanel grow>
      <UDashboardNavbar :title="$t('send')" />
      <UContainer class="overflow-auto">
        <UPage>
          <UPageBody>
            <SendForm />
          </UPageBody>
        </UPage>
      </UContainer>
    </UDashboardPanel>
  </UDashboardPage>
</template>

<style scoped>

</style>