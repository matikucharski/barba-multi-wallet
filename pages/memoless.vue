<script setup lang="ts">
import { assetFromStringEx } from '@xchainjs/xchain-util';
import type { MemolessSwap } from '~/types';
import { formatAmount } from '~/util/memolessSwap';

definePageMeta({
  middleware: 'auth',
  layout: 'dashboard'
});

const memolessStore = useMemolessStore();
const { walletSwaps } = storeToRefs(memolessStore);
const { locale } = useI18n();
const selectedHash = ref('');
const selectedSwap = computed(() => walletSwaps.value.find(swap => swap.registrationHash === selectedHash.value));

onMounted(() => {
  // an open swap shows its own errors, here the last known status stays in the list
  walletSwaps.value.forEach(swap => memolessStore.refreshSwap(swap).catch(() => {}));
});

function getTitle({ fromAsset, toAsset, amount }: MemolessSwap) {
  return `${formatAmount(amount)} ${assetFromStringEx(fromAsset).ticker} → ${assetFromStringEx(toAsset).ticker}`;
}
</script>

<template>
  <UDashboardPanel id="memoless">
    <template #header>
      <UDashboardNavbar :title="$t('memoless.title')" />
    </template>
    <template #body>
      <div class="w-full max-w-2xl mx-auto flex flex-col gap-4">
        <template v-if="selectedSwap">
          <div class="flex items-center justify-between gap-2">
            <UButton icon="i-heroicons-arrow-left-16-solid" variant="ghost" color="neutral" @click="selectedHash = ''">
              {{ $t('back') }}
            </UButton>
            <MemolessInfoButton />
          </div>
          <MemolessDeposit :key="selectedSwap.registrationHash" :swap="selectedSwap" />
        </template>
        <template v-else>
          <div class="flex flex-col items-start gap-2">
            <p class="text-muted">
              {{ $t('memoless.description') }}
            </p>
            <MemolessInfoButton />
          </div>
          <MemolessSwapForm @registered="hash => selectedHash = hash" />
          <UCard v-if="walletSwaps.length > 0">
            <template #header>
              {{ $t('memoless.history') }}
            </template>
            <ul class="flex flex-col divide-y divide-default">
              <li v-for="swap in walletSwaps" :key="swap.registrationHash">
                <button type="button" class="w-full flex items-center justify-between gap-2 py-3 text-left cursor-pointer hover:text-primary" @click="selectedHash = swap.registrationHash">
                  <span class="min-w-0">
                    <span class="block truncate">{{ getTitle(swap) }}</span>
                    <small class="text-muted">{{ new Date(swap.createdAt).toLocaleString(locale) }}</small>
                  </span>
                  <MemolessStatusBadge :status="swap.status" />
                </button>
              </li>
            </ul>
          </UCard>
        </template>
      </div>
    </template>
  </UDashboardPanel>
</template>
