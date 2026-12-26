<script setup lang="ts">
definePageMeta({
  middleware: 'auth',
  layout: 'dashboard'
});

const { sentSwap } = storeToRefs(useSwapStore());
</script>

<template>
  <UDashboardPanel id="swap">
    <template #header>
      <UDashboardNavbar :title="$t('swap')" />
    </template>
    <template #body>
      <div class="w-full max-w-2xl mx-auto flex flex-col gap-4">
        <SwapProgress v-if="sentSwap" />
        <SwapForm v-else />
        <UButton to="/memoless" variant="link" icon="i-heroicons-qr-code" class="self-start">
          {{ $t('memoless.link') }}
        </UButton>
      </div>
    </template>
  </UDashboardPanel>
</template>

<style scoped>

</style>