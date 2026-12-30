<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui';

const walletStore = useWalletStore();
const transactionsStore = useTransactionsStore();
const swapStore = useSwapStore();
const thorchainStatusStore = useThorchainStatusStore();
const { isSignedIn, getEnabledAddresses } = storeToRefs(walletStore);
const { isAnyPendingTransaction, totals } = storeToRefs(transactionsStore);
const { isSwapInProgress } = storeToRefs(swapStore);
const { t } = useI18n();
const route = useRoute();
const isWalletOpen = ref(false);
const isTransactionSidebarOpen = ref(false);
const isMobileMenuOpen = ref(false);

// The mobile menu closes by itself only on route change. These panels do not change the route,
// so without closing the menu here they would open hidden behind it.
function toggleWallet() {
  isMobileMenuOpen.value = false;
  isWalletOpen.value = !isWalletOpen.value;
}
function toggleTransactions() {
  isMobileMenuOpen.value = false;
  isTransactionSidebarOpen.value = !isTransactionSidebarOpen.value;
}

// the menu shows if any transaction is in progress, so they are checked also when the list is closed
function refreshWhile(isInProgress: Ref<boolean>, refresh: () => void, intervalMs: number) {
  let timer: ReturnType<typeof setInterval>;
  watch(isInProgress, (value) => {
    clearInterval(timer);
    if (value) {
      timer = setInterval(refresh, intervalMs);
    }
  }, { immediate: true });
  onUnmounted(() => clearInterval(timer));
}
refreshWhile(isAnyPendingTransaction, () => transactionsStore.refreshPage(), 15_000);
// the user can leave the swap page before the swap is finished
refreshWhile(isSwapInProgress, () => swapStore.refreshSwap(), 6_000);

watch(() => getEnabledAddresses.value.join(), () => {
  transactionsStore.clear(); // the list and the number of transactions belong to the previous addresses
  transactionsStore.loadTransactions();
}, { immediate: true });

// one place for all pages, the store skips it when the status is still fresh
watch(() => route.path, () => thorchainStatusStore.fetchStatus(), { immediate: true });
// a pause could end while the user was in another tab
function refreshStatusWhenVisible() {
  if (document.visibilityState === 'visible') {
    thorchainStatusStore.fetchStatus();
  }
}
// after sleep the tab is often visible before the connection is back
onMounted(() => {
  document.addEventListener('visibilitychange', refreshStatusWhenVisible);
  window.addEventListener('online', refreshStatusWhenVisible);
});
onUnmounted(() => {
  document.removeEventListener('visibilitychange', refreshStatusWhenVisible);
  window.removeEventListener('online', refreshStatusWhenVisible);
});

defineShortcuts({
  w: toggleWallet,
  t: toggleTransactions
});

const links = computed<NavigationMenuItem[]>(() => [{
  label: t('wallet'),
  icon: 'i-heroicons-wallet-solid',
  tooltip: {
    text: t('wallet'),
    kbds: ['w']
  },
  onSelect: toggleWallet
}, {
  label: t('swap'),
  icon: 'i-heroicons-arrows-right-left-16-solid',
  to: '/swap'
}, {
  label: t('memoless.title'),
  icon: 'i-heroicons-qr-code',
  to: '/memoless'
}, {
  label: t('send'),
  icon: 'i-heroicons-arrow-right-circle',
  to: '/send'
}, {
  label: t('transactions'),
  icon: 'i-heroicons-inbox',
  slot: 'transactions',
  tooltip: {
    text: t('transactions'),
    kbds: ['t']
  },
  onSelect: toggleTransactions
}, {
  label: t('thorchainStatus.title'),
  icon: 'i-heroicons-signal',
  slot: 'status',
  to: '/status'
}, {
  label: t('settings'),
  icon: 'i-heroicons-cog-8-tooth',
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
  <NuxtLoadingIndicator />
  <UDashboardGroup storage="local" storage-key="wallet-dashboard" unit="px">
    <UDashboardSidebar
      v-model:open="isMobileMenuOpen"
      resizable
      collapsible
      :min-size="200"
      :default-size="300"
      :max-size="400"
      :ui="{ footer: 'border-t border-default' }"
    >
      <template #header="{ collapsed }">
        <LogoFullImages v-if="!collapsed" />
      </template>

      <template #default="{ collapsed }">
        <UNavigationMenu :collapsed="collapsed" :items="links" orientation="vertical">
          <template #transactions-trailing>
            <LoadingBadge v-if="isAnyPendingTransaction" />
            <UBadge v-else-if="totals.all" color="neutral" variant="solid" size="sm" :label="totals.all.toString()" />
          </template>
          <!-- only icons are visible in the collapsed menu -->
          <template v-if="collapsed" #status-leading="{ item, active, ui }">
            <span class="relative flex">
              <UIcon :name="(item as NavigationMenuItem).icon" :class="ui.linkLeadingIcon({ active })" />
              <ThorchainStatusDot class="absolute -top-0.5 -end-0.5 ring-2 ring-bg" />
            </span>
          </template>
          <template #status-trailing>
            <ThorchainStatusDot />
          </template>
        </UNavigationMenu>
      </template>

      <template #footer="{ collapsed }">
        <div class="flex items-center gap-2" :class="collapsed ? 'flex-col' : 'w-full'">
          <UColorModeButton />
          <LanguageSelect />
          <LogoutButton class="ms-auto" />
        </div>
      </template>
    </UDashboardSidebar>
    <LazyWalletSidebar v-if="isSignedIn" v-model:is-sidebar-open="isWalletOpen" />
    <LazyTransactionsSidebar v-if="isSignedIn" v-model:is-sidebar-open="isTransactionSidebarOpen" />

    <slot />
  </UDashboardGroup>
</template>
