<script setup lang="ts">
const router = useRouter();
const walletStore = useWalletStore();
const { isSignedIn } = storeToRefs(walletStore);

const isSidebarOpen = ref(false);

function logout() {
  walletStore.logoutAndPersistKeystore();
  router.push('/');
}
</script>

<template>
  <UHeader title="Barba Wallet" :to="isSignedIn ? '/swap' : '/'" :toggle="false">
    <template #title>
      <LogoImages />
    </template>
    <template #right>
      <UColorModeButton />
      <LanguageSelect />
      <UButton
        v-if="isSignedIn"
        to="/settings"
        icon="i-heroicons-cog-16-solid"
        size="sm"
        color="neutral"
        square
        variant="ghost"
        :title="$t('settings')"
      />
      <UButton
        v-if="isSignedIn"
        icon="i-heroicons-wallet-solid"
        size="sm"
        color="neutral"
        square
        variant="ghost"
        :title="$t('wallet')"
        @click="isSidebarOpen = true"
      />
      <UButton v-if="isSignedIn" :label="$t('logout')" color="warning" variant="ghost" @click="logout" />
    </template>
  </UHeader>
  <LazyWalletSidebar v-if="isSignedIn" v-model:is-sidebar-open="isSidebarOpen" />
</template>

<style scoped>

</style>