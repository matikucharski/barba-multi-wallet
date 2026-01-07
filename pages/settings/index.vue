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
  walletStore.logout();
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
      toast.add({ title: t('shareInfo'), color: 'green' });
    }).catch((err: Error) => {
      // eslint-disable-next-line no-console
      console.error(err);
      return copyToClipboard(url);
    }).then(_ =>
      toast.add({ title: t('copyInfo'), color: 'green' })
    );
  } else {
    await copyToClipboard(url);
    toast.add({ title: t('copyInfo'), color: 'green' });
  }
}
</script>

<template>
  <UDashboardPage>
    <NuxtLoadingIndicator />
    <UDashboardPanel grow>
      <UDashboardNavbar :title="$t('settings')" />
      <UDashboardPanelContent class="pb-24">
        <UDashboardSection :title="$t('shareWallet')" :description="$t('shareWalletDescription')">
          <template #links>
            <UButton @click="shareKeystoreLink">
              {{ $t('shareWallet') }}
            </UButton>
          </template>
        </UDashboardSection>
        <UDivider class="mb-4" />
        <UDashboardSection :title="$t('forgetWalletAndLogout')" :description="$t('forgetWalletAndLogoutDescription')">
          <template #links>
            <UButton color="amber" :disabled="isLoading" @click="forgetWallet">
              {{ $t('forgetWalletAndLogout') }}
            </UButton>
          </template>
        </UDashboardSection>
      </UDashboardPanelContent>
    </UDashboardPanel>
  </UDashboardPage>
</template>

<style scoped>

</style>