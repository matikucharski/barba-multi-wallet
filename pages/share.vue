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
    toast.add({ title: 'Successfully imported wallet', color: 'success' });
  } catch (e) {
    toast.add({ title: 'Invalid url', color: 'error' });
    navigateTo('/');
  }
}
parseKeystore();

</script>

<template>
  <UContainer>
    <UPage v-if="isKeystoreReady" class="max-w-2xl mx-auto">
      <UPageHeader
        :headline="$t('importedWallet')"
        :title="$t('importedWalletTitle')"
        :description="$t('importedWalletDescription')"
      />
      <UPageBody>
        <LoginForm />
      </UPageBody>
    </UPage>
  </UContainer>
</template>

<style scoped>

</style>