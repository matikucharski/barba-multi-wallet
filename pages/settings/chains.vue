<script setup lang="ts">
import { chainFullNameMap } from '~/util';
import ConfirmKeystorePassword from '~/components/modals/ConfirmKeystorePassword.vue';

definePageMeta({
  middleware: 'auth',
  layout: 'dashboard'
});
const walletStore = useWalletStore();
const cachedChainsToShow = ref([...walletStore.chainsToShow]);
const { t } = useI18n();
const toast = useToast();
const isConfirmPasswordModalOpen = ref(false);
const isLoading = ref(false);

const chainsVisibility = computed<{ [key: string]: boolean }>(() => ({
  THOR: cachedChainsToShow.value.includes('THOR'),
  BTC: cachedChainsToShow.value.includes('BTC'),
  LTC: cachedChainsToShow.value.includes('LTC'),
  BCH: cachedChainsToShow.value.includes('BCH'),
  DOGE: cachedChainsToShow.value.includes('DOGE')
}));

const chains = [
  {
    name: 'THOR',
    label: 'THOR',
    description: chainFullNameMap.THOR
  },
  {
    name: 'BTC',
    label: 'BTC',
    description: chainFullNameMap.BTC
  },
  {
    name: 'LTC',
    label: 'LTC',
    description: chainFullNameMap.LTC
  },
  {
    name: 'BCH',
    label: 'BCH',
    description: chainFullNameMap.BCH
  },
  {
    name: 'DOGE',
    label: 'DOGE',
    description: chainFullNameMap.DOGE
  }
];

function onChange(chainName: string, isAdded: boolean) {
  if (isAdded) {
    cachedChainsToShow.value.push(chainName);
  } else {
    cachedChainsToShow.value = cachedChainsToShow.value.filter(chain => chainName !== chain);
  }
}

async function connectNewChains(seed: string) {
  try {
    walletStore.$patch({
      chainsToShow: [...cachedChainsToShow.value] // a copy, because the user can still change the switches
    });
    await walletStore.fetchSupportedAddresses(seed);
    walletStore.fetchAllBalances();
    isConfirmPasswordModalOpen.value = false;
    toast.add({ title: t('successSaveChains'), color: 'success' });
  } finally {
    isLoading.value = false;
  }
}
</script>

<template>
  <UDashboardPanel id="settings-chains">
    <template #header>
      <UDashboardNavbar :title="$t('chainsSettings')" />
    </template>
    <template #body>
      <AppSection
        :title="$t('selectChains')"
        :description="$t('chainsSettingsDescription')"
        orientation="horizontal"
      >
        <UCard :ui="{ body: 'divide-y divide-default gap-4 flex flex-col' }">
          <UFormField
            v-for="chain in chains"
            :key="chain.name"
            :name="chain.name"
            :label="chain.label"
            :description="chain.description"
            class="flex items-center justify-between pt-4 first:pt-0 gap-2"
            :ui="{ container: 'flex mt-0' }"
          >
            <USwitch :model-value="chainsVisibility[chain.name]" @update:model-value="(val: boolean) => onChange(chain.name, val)" />
          </UFormField>
          <div class="pt-4">
            <UButton color="primary" variant="solid" :label="$t('saveAndReconnect')" @click="isConfirmPasswordModalOpen = true" />
          </div>
        </UCard>
      </AppSection>
      <ConfirmKeystorePassword v-model:is-open="isConfirmPasswordModalOpen" v-model:is-loading="isLoading" @confirm="connectNewChains" />
    </template>
  </UDashboardPanel>
</template>

<style scoped>

</style>