<script setup lang="ts">
const router = useRouter();
const walletStore = useWalletStore();
const { isSignedIn } = storeToRefs(walletStore);
function logout() {
  walletStore.logoutAndPersistKeystore();
  router.push('/');
}
</script>

<template>
  <UButton v-if="isSignedIn" :label="$t('logout')" color="warning" variant="ghost" @click="logout" />
</template>

<style scoped>

</style>