<script setup lang="ts">

// const { t } = useI18n();
// const walletStore = useWalletStore();
// const { isSignedIn } = storeToRefs(walletStore);
//
// const links = computed(() => [{
//   label: t('swaps'),
//   to: '/swap'
// }, {
//   label: t('savers'),
//   to: '/wallet'
// }, {
//   label: t('wallet'),
//   to: '/wallet'
// }]);
</script>

<template>
  <UFooter>
    <template #left>
      kryptowiedza.com © {{ new Date().getFullYear() }}
    </template>

    <template #right>
      <UButton
        square
        color="neutral"
        variant="ghost"
        icon="i-simple-icons-x"
        to="https://x.com/thordefi"
        target="_blank"
        aria-label="X"
      />
      <!--      <UButton color="neutral" variant="ghost" to="https://x.com/thordefi" target="_blank">-->
      <!--        <UIcon name="i-simple-icons-telegram" dynamic />-->
      <!--      </UButton>-->
    </template>
  </UFooter>
</template>

<style scoped>

</style>