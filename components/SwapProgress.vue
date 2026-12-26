<script setup lang="ts">
import { THORCHAIN_TRACKER_URL } from '~/api/thorchainEndpoints';
import { secondsToHms } from '~/util/fileUtils';
import { formatAmount } from '~/util/memolessSwap';

// the state is refreshed by the dashboard layout, also when the user is on another page
const { sentSwap: swap, swapStatus, isSwapInProgress } = storeToRefs(useSwapStore());

const looks = {
  confirming: { icon: 'i-eos-icons-loading', color: 'text-primary' },
  swapping: { icon: 'i-eos-icons-loading', color: 'text-primary' },
  success: { icon: 'i-heroicons-check-circle', color: 'text-success' },
  refunded: { icon: 'i-heroicons-arrow-uturn-left', color: 'text-warning' },
  failed: { icon: 'i-heroicons-x-circle', color: 'text-error' }
};
const look = computed(() => looks[swapStatus.value]);
const steps = computed(() => {
  const isReceived = swapStatus.value === 'swapping';
  return [
    { name: 'sent', icon: 'i-heroicons-check-circle' },
    { name: 'received', icon: isReceived ? 'i-heroicons-check-circle' : 'i-eos-icons-loading' },
    { name: 'paidOut', icon: isReceived ? 'i-eos-icons-loading' : 'i-heroicons-clock' }
  ];
});
const hasTarget = computed(() => isSwapInProgress.value || swapStatus.value === 'success'); // nothing is paid out there otherwise
const output = computed(() => {
  const [coin] = swap.value.result?.received ?? [];
  return `${coin ? formatAmount(coin.amount) : `≈ ${swap.value.expectedOutput}`} ${swap.value.toAsset.ticker}`;
});

onUnmounted(() => {
  if (!isSwapInProgress.value) {
    swap.value = null; // the result was already seen, so the next visit starts with the form
  }
});
</script>

<template>
  <UCard data-test="swap-progress">
    <div class="flex flex-col items-center gap-4 text-center" aria-live="polite">
      <UIcon :name="look.icon" class="size-14" :class="look.color" />
      <div class="flex flex-col gap-1">
        <h2 class="text-xl font-semibold text-highlighted">
          {{ $t(`swapProgress.statuses.${swapStatus}`) }}
        </h2>
        <p class="text-muted">
          {{ $t(`swapProgress.descriptions.${swapStatus}`, { asset: swap.fromAsset.ticker, target: swapStatus === 'success' ? output : swap.toAsset.ticker }) }}
        </p>
        <p v-if="swap.result?.isPartlyRefunded" class="text-muted">
          {{ $t('memoless.partlyRefunded') }}
        </p>
        <p v-if="swap.result?.reason" class="text-sm text-muted wrap-anywhere">
          {{ $t('swapProgress.reason', { reason: swap.result.reason }) }}
        </p>
      </div>
      <div class="flex flex-wrap items-center justify-center gap-2 text-lg font-medium">
        <span class="flex items-center gap-1.5">{{ swap.amount }} {{ swap.fromAsset.ticker }} <AssetTypeBadge :type="swap.fromAsset.type" /></span>
        <template v-if="hasTarget">
          <UIcon name="i-heroicons-arrow-right-20-solid" class="size-5 text-muted" />
          <span class="flex items-center gap-1.5">{{ output }} <AssetTypeBadge :type="swap.toAsset.type" /></span>
        </template>
      </div>
      <ol v-if="isSwapInProgress" class="flex flex-col gap-2 text-left" data-test="steps">
        <li v-for="step in steps" :key="step.name" class="flex items-center gap-2">
          <UIcon :name="step.icon" class="size-5 shrink-0 text-primary" />
          {{ $t(`swapProgress.steps.${step.name}`) }}
        </li>
      </ol>
      <dl v-if="hasTarget" class="text-sm">
        <template v-if="isSwapInProgress && swap.durationSeconds">
          <dt class="text-muted">
            {{ $t('estimatedSwapDuration') }}
          </dt>
          <dd class="mb-2">
            ~ {{ secondsToHms(swap.durationSeconds) }}
          </dd>
        </template>
        <dt class="text-muted">
          {{ $t('destinationAddress') }}
        </dt>
        <dd class="wrap-anywhere">
          {{ swap.destinationAddress }}
        </dd>
      </dl>
      <p v-if="isSwapInProgress" class="text-sm text-muted">
        {{ $t('swapProgress.canLeave') }}
      </p>
    </div>

    <template #footer>
      <div class="flex flex-wrap justify-center gap-2">
        <UButton :variant="isSwapInProgress ? 'outline' : 'solid'" data-test="new-swap" @click="swap = null">
          {{ $t('swapProgress.newSwap') }}
        </UButton>
        <UButton :to="`${THORCHAIN_TRACKER_URL}/${swap.hash}`" target="_blank" external color="neutral" variant="subtle" trailing-icon="i-heroicons-arrow-top-right-on-square">
          {{ $t('memoless.track') }}
        </UButton>
      </div>
    </template>
  </UCard>
</template>
