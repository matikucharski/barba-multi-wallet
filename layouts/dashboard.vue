<script setup lang="ts">
const walletStore = useWalletStore();
const transactionsStore = useTransactionsStore();
const { isSignedIn } = storeToRefs(walletStore);
const { isAnyPendingTransaction, numberOfTransactions } = storeToRefs(transactionsStore);
const { t } = useI18n();
const route = useRoute();
const isWalletOpen = ref(false);
const isTransactionSidebarOpen = ref(false);

defineShortcuts({
  W: {
    handler: () => {
      isWalletOpen.value = !isWalletOpen.value;
    }
  },
  T: {
    handler: () => {
      isTransactionSidebarOpen.value = !isTransactionSidebarOpen.value;
    }
  }
});

const links = computed(() => [{
  label: t('wallet'),
  icon: 'i-heroicons-wallet-solid',
  tooltip: {
    text: t('wallet'),
    shortcuts: ['w']
  },
  click: () => { isWalletOpen.value = !isWalletOpen.value; }
}, {
  label: t('swap'),
  icon: 'i-heroicons-arrows-right-left-16-solid',
  to: '/swap'
}, {
  label: t('send'),
  icon: 'i-heroicons-arrow-right-circle',
  to: '/send'
}, {
  label: t('transactions'),
  icon: 'i-heroicons-inbox',
  tooltip: {
    text: t('transactions'),
    shortcuts: ['t']
  },
  badge: numberOfTransactions.value.toString(),
  click: () => { isTransactionSidebarOpen.value = !isTransactionSidebarOpen.value; }
}, {
  label: t('settings'),
  icon: 'i-heroicons-cog-8-tooth',
  collapsible: true,
  defaultOpen: route.path.startsWith('/settings'),
  children: [
    {
      label: t('general'),
      to: '/settings'
    },
    {
      label: t('chains'),
      to: '/settings/chains'
    }
  ]
}]);
</script>

<template>
  <UDashboardLayout>
    <UDashboardPanel :width="300" :resizable="{ min: 200, max: 400 }" collapsible>
      <UDashboardNavbar>
        <template #left>
          <LogoFullImages />
        </template>
      </UDashboardNavbar>

      <UDashboardSidebar>
        <UDashboardSidebarLinks :links="links">
          <template #badge="{ link }">
            <template v-if="link.icon === 'i-heroicons-inbox'">
              <LoadingBadge v-if="isAnyPendingTransaction" />
              <UBadge v-else color="gray" variant="solid" size="xs" :label="link.badge as string" />
            </template>
          </template>
        </UDashboardSidebarLinks>
        <template #footer>
          <UColorModeButton />
          <LanguageSelect />
          <LogoutButton />
        </template>
      </UDashboardSidebar>
    </UDashboardPanel>
    <LazyWalletSidebar v-if="isSignedIn" v-model:is-sidebar-open="isWalletOpen" />
    <LazyTransactionsSidebar v-if="isSignedIn" v-model:is-sidebar-open="isTransactionSidebarOpen" />

    <slot />
  </UDashboardLayout>
</template>