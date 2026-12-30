<script setup lang="ts">
import { type AnyAsset, AssetType } from '@xchainjs/xchain-util';
import type { SwapSummaryRow } from '~/types';
import { getNetworkName } from '~/util/memolessAssets';
import { formatAmount } from '~/util/memolessSwap';

// Result of a quote, the same for a swap from this wallet and from another one
interface Props {
  asset: AnyAsset;
  /** Amounts are integers with 8 decimals */
  expectedOutput: bigint;
  minOutput: bigint;
  isInParts?: boolean;
  rows: SwapSummaryRow[];
}
const props = defineProps<Props>();

// the same coin can be on many networks, e.g. USDC. Other assets are kept on THORChain and have a badge
const network = computed(() => [AssetType.NATIVE, AssetType.TOKEN].includes(props.asset.type) ? getNetworkName(props.asset) : null);
</script>

<template>
  <UCard data-test="summary">
    <dl class="grid gap-3 sm:grid-cols-2">
      <div class="rounded-lg bg-elevated/50 p-4" data-test="expected-output">
        <dt class="text-sm text-muted">
          {{ $t('swapSummary.expected') }}
        </dt>
        <dd>
          <span class="flex flex-wrap items-center gap-x-2 text-xl font-semibold text-highlighted wrap-anywhere">≈ {{ formatAmount(props.expectedOutput) }} {{ props.asset.ticker }} <AssetTypeBadge :type="props.asset.type" /></span>
          <small v-if="network" class="block text-muted">{{ $t('memoless.network', { network }) }}</small>
          <small class="block text-muted">{{ $t('swapSummary.expectedHint') }}</small>
        </dd>
      </div>
      <div class="rounded-lg bg-primary/10 p-4" data-test="min-output">
        <dt class="text-sm text-muted">
          {{ $t('swapSummary.atLeast') }}
        </dt>
        <dd>
          <span class="flex flex-wrap items-center gap-x-2 text-xl font-semibold text-highlighted wrap-anywhere">{{ formatAmount(props.minOutput) }} {{ props.asset.ticker }} <AssetTypeBadge :type="props.asset.type" /></span>
          <small class="block text-muted">{{ $t(props.isInParts ? 'swapSummary.atLeastInPartsHint' : 'swapSummary.atLeastHint') }}</small>
        </dd>
      </div>
    </dl>
    <dl class="flex flex-col gap-3 pt-4 text-sm">
      <div v-for="row in props.rows" :key="row.label" class="flex justify-between gap-4">
        <dt class="text-muted">
          {{ row.label }}
        </dt>
        <dd class="text-right">
          <UBadge v-if="row.badge" color="secondary" size="xs" class="me-2">
            {{ row.badge }}
          </UBadge>
          <span class="font-medium">{{ row.value }}</span>
          <small v-if="row.hint" class="block text-muted">{{ row.hint }}</small>
        </dd>
      </div>
    </dl>
  </UCard>
</template>
