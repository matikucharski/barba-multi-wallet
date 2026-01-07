<script setup lang="ts">
definePageMeta({
  validate: (route) => {
    return !!route.query.k;
  }
});
const route = useRoute();
const toast = useToast();
const walletStore = useWalletStore();

const isKeystoreReady = ref(false);

function parseKeystore () {
  try {
    const keystore = JSON.parse(decodeURIComponent(route.query.k as string));
    walletStore.logout(keystore); // this logs out and sets new keystore
    isKeystoreReady.value = true;
    toast.add({ title: 'Successfully imported wallet', color: 'green' });
  } catch (e) {
    toast.add({ title: 'Invalid url', color: 'red' });
    navigateTo('/');
  }
}
parseKeystore();

</script>

<template>
  <UContainer>
    <UPage v-if="isKeystoreReady">
      <template #left />
      <UPageHeader
        :headline="$t('importedWallet')"
        :title="$t('importedWalletTitle')"
        :description="$t('importedWalletDescription')"
      />
      <UPageBody>
        <LoginForm />
      </UPageBody>
      <template #right />
    </UPage>
  </UContainer>
</template>

<style scoped>

</style>