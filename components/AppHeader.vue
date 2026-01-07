<script setup lang="ts">
const router = useRouter();
const { locale } = useI18n();
const walletStore = useWalletStore();
const { isSignedIn } = storeToRefs(walletStore);

const languageOptions = [
  {
    id: 'pl',
    label: 'PL'
    // icon: 'i-circle-flags-pl'
  },
  {
    id: 'en',
    label: 'EN'
    // icon: 'i-circle-flags-en'
  }
];

const isSidebarOpen = ref(false);

function logout() {
  walletStore.logoutAndPersistKeystore();
  router.push('/');
}
</script>

<template>
  <UHeader title="Synth Swaps" :to="isSignedIn ? '/swap' : '/'">
    <template #logo>
      <!--      <UColorModeImage class="w-auto h-14 hidden sm:block" light="/logo_black.svg" dark="/logo_white.svg" />-->
      <!--      <UColorModeImage class="w-auto h-14 sm:hidden" light="/bulb_black.svg" dark="/bulb_white.svg" />-->
      <LogoImages />
    </template>
    <template #right>
      <UColorModeButton />
      <USelectMenu v-model="locale" value-attribute="id" :options="languageOptions" />
      <UButton 
        v-if="isSignedIn"
        to="/settings"
        icon="i-heroicons-cog-16-solid"
        size="sm"
        color="gray"
        square
        variant="ghost"
        :title="$t('settings')"
      />
      <UButton
        v-if="isSignedIn"
        icon="i-heroicons-wallet-solid"
        size="sm"
        color="gray"
        square
        variant="ghost"
        :title="$t('wallet')"
        @click="isSidebarOpen = true"
      />
      <UButton v-if="isSignedIn" :label="$t('logout')" color="amber" variant="ghost" @click="logout" />
    </template>
  </UHeader>
  <LazyWalletSidebar v-if="isSignedIn" v-model:is-sidebar-open="isSidebarOpen" />
</template>

<style scoped>

</style>