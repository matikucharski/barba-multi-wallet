<script setup lang="ts">
// definePageMeta({
//   layout: 'dashboard'
// });
const runtimeConfig = useRuntimeConfig();
// eslint-disable-next-line no-console
console.log('commit hash', runtimeConfig.public.commitHash);
const walletStore = useWalletStore();

const { isSignedIn, keystore } = storeToRefs(walletStore);
</script>

<template>
  <UContainer>
    <UPage v-if="!isSignedIn && !keystore">
      <template #left />
      <UPageHeader
        :headline="$t('login')"
        :title="$t('loginTitle')"
        :description="$t('loginDescription')"
      />
      <UPageBody>
        <KeystoreInput />
      </UPageBody>
      <template #right />
    </UPage>
    <UPage v-else-if="!isSignedIn && keystore">
      <template #left />
      <UPageHeader
        :headline="$t('rememberedLogin')"
        :title="$t('rememberedLoginTitle')"
        :description="$t('rememberedLoginDescription')"
      />
      <UPageBody>
        <LoginForm />
      </UPageBody>
      <template #right />
    </UPage>
  </UContainer>
</template>
