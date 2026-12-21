<script setup lang="ts">
import { copyToClipboard } from '~/util/fileUtils';

definePageMeta({
  middleware: 'auth',
  layout: 'dashboard'
});
const walletStore = useWalletStore();
const { t } = useI18n();
const toast = useToast();

const isLoading = ref(false);

function forgetWallet() {
  isLoading.value = true;
  walletStore.forgetWallet();
  navigateTo('/');
}

async function shareKeystoreLink() {
  const keystoreString = `?k=${encodeURIComponent(JSON.stringify(walletStore.keystore))}`;
  const url = `${location.origin}/share${keystoreString}`;
  if (navigator.share) {
    // we can use share feature
    navigator.share({
      title: 'Export wallet settings',
      url
    }).then(() => {
      toast.add({ title: t('shareInfo'), color: 'success' });
    }).catch((err: Error) => {
      // eslint-disable-next-line no-console
      console.error(err);
      return copyToClipboard(url);
    }).then(_ =>
      toast.add({ title: t('copyInfo'), color: 'success' })
    );
  } else {
    await copyToClipboard(url);
    toast.add({ title: t('copyInfo'), color: 'success' });
  }
}
</script>

<template>
  <UDashboardPanel id="settings">
    <template #header>
      <UDashboardNavbar :title="$t('settings')" />
    </template>
    <template #body>
      <AppSection :title="$t('shareWallet')" :description="$t('shareWalletDescription')">
        <template #links>
          <UButton @click="shareKeystoreLink">
            {{ $t('shareWallet') }}
          </UButton>
        </template>
      </AppSection>
      <USeparator />
      <AppSection :title="$t('forgetWalletAndLogout')" :description="$t('forgetWalletAndLogoutDescription')">
        <template #links>
          <UButton color="warning" :disabled="isLoading" @click="forgetWallet">
            {{ $t('forgetWalletAndLogout') }}
          </UButton>
        </template>
      </AppSection>
    </template>
  </UDashboardPanel>
</template>

<style scoped>

</style>