<script setup lang="ts">
import { coinLogoMap } from '~/util/fileUtils';
import { getNetworkName } from '~/util/memolessAssets';
import type { ThorchainAction } from '~/util/thorchainStatus';

// Lists only what does not work, so the list is empty most of the time
const { status, health, height, isStalled, isPaused, hasFailed, isUnresponsive, updatedAt, pausedChains } = storeToRefs(useThorchainStatusStore());
const { inactivePools } = storeToRefs(usePoolsStore());
const { t, locale } = useI18n();

const workingChains = computed(() => status.value?.chains.filter(({ paused }) => paused.length === 0) ?? []);
// pool names of tokens end with the address of the contract
const inactiveAssets = computed(() => [...new Set([...status.value?.assets ?? [], ...inactivePools.value])].map(pool => pool.split('-')[0]));

// the same colors as of the dot in the menu
const summary = computed(() => {
  if (isUnresponsive.value) {
    return { key: 'unresponsive', color: 'error', icon: 'i-heroicons-x-circle' } as const;
  }
  if (!health.value) {
    return { key: 'unknown', color: 'neutral', icon: 'i-heroicons-question-mark-circle' } as const;
  }
  if (isStalled.value) {
    return { key: 'stalled', color: 'error', icon: 'i-heroicons-x-circle' } as const;
  }
  if (isPaused.value('swap')) {
    return health.value === 'unavailable'
      ? { key: 'swapsPaused', color: 'error', icon: 'i-heroicons-x-circle' } as const
      : { key: 'swapsPaused', color: 'warning', icon: 'i-heroicons-pause-circle' } as const;
  }
  if (health.value === 'paused') {
    return { key: 'partlyPaused', color: 'warning', icon: 'i-heroicons-pause-circle' } as const;
  }
  return { key: 'working', color: 'success', icon: 'i-heroicons-check-circle' } as const;
});

/** Trade and secured assets are mentioned only when just one of them is paused. */
function getLabels(paused: ThorchainAction[]) {
  const labels: string[] = [];
  const add = (label: string) => labels.push(label);
  const addPair = (secured: ThorchainAction, trade: ThorchainAction, both?: string) => {
    const found = [secured, trade].filter(action => paused.includes(action));
    if (both && found.length === 2) {
      add(both);
    } else {
      found.forEach(add);
    }
  };
  if (paused.includes('swap')) {
    add('swap');
  } else {
    addPair('securedSwap', 'tradeSwap');
  }
  addPair('securedDeposit', 'tradeDeposit', 'deposit');
  addPair('securedWithdraw', 'tradeWithdraw', 'withdraw');
  if (paused.includes('payout')) { add('payout'); }
  if (paused.includes('memoless')) { add('memoless'); }
  return labels;
}

const pausedRows = computed(() => {
  const rows = pausedChains.value.map(({ chain, paused }) => ({ chain, name: getNetworkName({ chain }), logo: coinLogoMap[chain], labels: getLabels(paused) }));
  if (status.value?.network.length) {
    rows.unshift({ chain: 'THORChain', name: t('thorchainStatus.allChains'), logo: coinLogoMap.THOR, labels: getLabels(status.value.network) });
  }
  return rows;
});
// a payout is the only action whose name does not explain it
const isAnyPayoutPaused = computed(() => pausedRows.value.some(({ labels }) => labels.includes('payout')));
const updatedTime = computed(() => new Date(updatedAt.value).toLocaleTimeString(locale.value, { hour: '2-digit', minute: '2-digit' }));
</script>

<template>
  <USkeleton v-if="!health && !hasFailed" class="h-20 w-full" />
  <template v-else>
    <UAlert
      :color="summary.color"
      variant="soft"
      :icon="summary.icon"
      :title="$t(`thorchainStatus.summary.${summary.key}.title`)"
      :description="$t(`thorchainStatus.summary.${summary.key}.description`)"
      data-test="summary"
    />

    <UCard v-if="pausedRows.length">
      <template #header>
        {{ $t('thorchainStatus.pausedNow') }}
      </template>
      <ul class="flex flex-col divide-y divide-default" data-test="paused">
        <li v-for="row in pausedRows" :key="row.chain" class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
          <span class="flex items-center gap-2 font-medium shrink-0">
            <UAvatar :src="row.logo" :alt="row.chain" size="xs" />
            {{ row.name }}
          </span>
          <span class="flex flex-wrap gap-1.5 sm:justify-end">
            <UBadge v-for="label in row.labels" :key="label" color="warning" variant="soft">
              {{ $t(`thorchainStatus.actions.${label}`) }}
            </UBadge>
          </span>
        </li>
      </ul>
      <p v-if="isAnyPayoutPaused" class="text-sm text-muted pt-4">
        {{ $t('thorchainStatus.payoutExplanation') }}
      </p>
    </UCard>

    <UCard v-if="workingChains.length && health !== 'unavailable' && !isPaused('swap')">
      <template #header>
        <!-- a pause of all chains concerns also these ones -->
        {{ $t(status.network.length ? 'thorchainStatus.noOtherPauses' : 'thorchainStatus.workingNormally') }}
      </template>
      <ul class="flex flex-wrap gap-x-5 gap-y-3" data-test="working">
        <li v-for="{ chain } in workingChains" :key="chain" class="flex items-center gap-2 text-sm">
          <UAvatar :src="coinLogoMap[chain]" :alt="chain" size="2xs" />
          {{ getNetworkName({ chain }) }}
        </li>
      </ul>
    </UCard>

    <UCard v-if="inactiveAssets.length">
      <template #header>
        {{ $t('thorchainStatus.inactiveAssets') }}
      </template>
      <div class="flex flex-wrap gap-1.5" data-test="inactive-assets">
        <UBadge v-for="asset in inactiveAssets" :key="asset" color="neutral" variant="soft">
          {{ asset }}
        </UBadge>
      </div>
      <p class="text-sm text-muted pt-4">
        {{ $t('thorchainStatus.inactiveAssetsDescription') }}
      </p>
    </UCard>

    <p v-if="status" class="text-sm text-muted" data-test="updated">
      <span v-if="hasFailed" class="text-warning">{{ $t('thorchainStatus.refreshFailed') }}</span>
      {{ $t('thorchainStatus.updatedAt', { time: updatedTime }) }}
      <template v-if="height">
        · {{ $t('thorchainStatus.block', { height: height.toLocaleString(locale) }) }}
      </template>
    </p>
  </template>
</template>
