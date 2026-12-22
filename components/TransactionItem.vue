<script setup lang="ts">
import { THORCHAIN_EXPLORER_URL, THORCHAIN_TRACKER_URL } from '~/api/thorchainEndpoints';
import type { ThorchainTransaction, ThorchainTransactionType, TransactionCoin } from '~/types';
import { copyToClipboard } from '~/util/fileUtils';
import { formatAmount } from '~/util/memolessSwap';

interface Props {
  transaction: ThorchainTransaction;
}
interface Detail {
  label: string;
  value?: string;
  isCopyable?: boolean;
}
const props = defineProps<Props>();

const toast = useToast();
const { t, locale } = useI18n();

const icons: Partial<Record<ThorchainTransactionType, string>> = {
  sent: 'i-heroicons-arrow-up-right-20-solid',
  received: 'i-heroicons-arrow-down-left-20-solid',
  swap: 'i-heroicons-arrows-right-left-20-solid',
  limitSwap: 'i-heroicons-arrows-right-left-20-solid',
  tradeDeposit: 'i-heroicons-arrow-down-on-square-20-solid',
  tradeWithdraw: 'i-heroicons-arrow-up-on-square-20-solid',
  securedDeposit: 'i-heroicons-arrow-down-on-square-20-solid',
  securedWithdraw: 'i-heroicons-arrow-up-on-square-20-solid'
};
const statusColors = {
  success: 'success',
  pending: 'warning',
  refunded: 'neutral',
  failed: 'error'
} as const;

const icon = computed(() => icons[props.transaction.type] ?? 'i-heroicons-document-text-20-solid');
const date = computed(() => new Date(props.transaction.date).toLocaleString(locale.value, { dateStyle: 'medium', timeStyle: 'short' }));
const isFailed = computed(() => props.transaction.status === 'failed');
// refunded coins came back and in a failed transaction they were not sent, so there is no minus
const spentSign = computed(() => ['success', 'pending'].includes(props.transaction.status) ? '−' : '');

const details = computed((): Detail[] => {
  const { reason, contract, from, to, networkFees, liquidityFee, slip, affiliateFee, memo, hash, outboundHash, height } = props.transaction;
  const rows: Detail[] = [
    { label: 'status', value: t(`transactionHistory.statuses.${props.transaction.status}`) },
    { label: 'reason', value: reason },
    { label: 'contract', value: contract },
    { label: 'from', value: from, isCopyable: true },
    { label: 'to', value: to, isCopyable: true },
    { label: 'networkFee', value: networkFees.map(formatCoin).join(' + ') },
    { label: 'liquidityFee', value: liquidityFee && `${formatAmount(liquidityFee)} RUNE` },
    { label: 'slip', value: slip && formatPercent(slip) },
    { label: 'affiliateFee', value: affiliateFee && formatPercent(affiliateFee) },
    { label: 'memo', value: memo, isCopyable: true },
    { label: 'hash', value: hash, isCopyable: true },
    { label: 'outboundHash', value: outboundHash, isCopyable: true },
    { label: 'block', value: height }
  ];
  return rows.filter(({ value }) => value);
});

function formatCoin({ asset, amount }: TransactionCoin) {
  return `${formatAmount(amount)} ${asset.ticker}`;
}

function formatUsd(value: number) {
  const format = (usd: number) => usd.toLocaleString(locale.value, { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol' });
  return value < 0.01 ? `< ${format(0.01)}` : `≈ ${format(value)}`;
}

function formatPercent(value: number) {
  return `${value.toLocaleString(locale.value)}%`;
}

function copy(text: string) {
  copyToClipboard(text);
  toast.add({ color: 'success', title: t('transactionHistory.copied'), duration: 2000 });
}
</script>

<template>
  <UCollapsible class="rounded-lg border border-default bg-default" data-test="transaction">
    <button type="button" class="group w-full flex items-center gap-3 p-3 text-left cursor-pointer rounded-lg hover:bg-elevated/50">
      <span class="flex items-center justify-center size-9 shrink-0 rounded-full bg-elevated">
        <UIcon :name="icon" class="size-5" :class="isFailed ? 'text-error' : 'text-primary'" />
      </span>
      <span class="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-x-3 gap-y-1">
        <span class="min-w-0">
          <span class="flex flex-wrap items-center gap-x-1.5 font-semibold text-highlighted">
            {{ $t(`transactionHistory.types.${transaction.type}`) }}
            <UBadge
              v-if="transaction.status !== 'success'"
              :color="statusColors[transaction.status]"
              :icon="transaction.status === 'pending' ? 'i-eos-icons-loading' : undefined"
              variant="subtle"
              size="sm"
              data-test="status"
            >
              {{ $t(`transactionHistory.statuses.${transaction.status}`) }}
            </UBadge>
          </span>
          <span class="block text-sm text-muted">{{ date }}</span>
        </span>
        <span class="flex flex-col sm:items-end min-w-0 text-sm sm:text-right break-all" :class="{ 'line-through text-muted': isFailed }" data-test="amounts">
          <span v-for="(coin, index) in transaction.spent" :key="`spent-${index}`" class="flex flex-wrap sm:justify-end items-center gap-x-1.5">
            {{ spentSign }}{{ formatCoin(coin) }} <AssetTypeBadge :type="coin.asset.type" />
            <span v-if="coin.usdValue" class="text-xs text-muted" :title="$t('transactionHistory.usdValue')" data-test="usd">{{ formatUsd(coin.usdValue) }}</span>
          </span>
          <span v-for="(coin, index) in transaction.received" :key="`received-${index}`" class="flex flex-wrap sm:justify-end items-center gap-x-1.5" :class="{ 'text-success': !isFailed }">
            {{ isFailed ? '' : '+' }}{{ formatCoin(coin) }} <AssetTypeBadge :type="coin.asset.type" />
            <span v-if="coin.usdValue" class="text-xs text-muted" :title="$t('transactionHistory.usdValue')" data-test="usd">{{ formatUsd(coin.usdValue) }}</span>
          </span>
          <span v-if="transaction.targetAsset" class="flex items-center gap-x-1.5 text-muted">
            → {{ transaction.targetAsset.ticker }} <AssetTypeBadge :type="transaction.targetAsset.type" />
          </span>
        </span>
      </span>
      <UIcon name="i-heroicons-chevron-down-20-solid" class="size-5 shrink-0 text-muted transition-transform group-data-[state=open]:rotate-180" />
    </button>
    <template #content>
      <div class="flex flex-col gap-3 border-t border-default p-3 text-sm" data-test="details">
        <dl class="grid sm:grid-cols-[auto_1fr] gap-x-4 sm:gap-y-2">
          <template v-for="{ label, value, isCopyable } in details" :key="label">
            <dt class="text-muted">
              {{ $t(`transactionHistory.details.${label}`) }}
            </dt>
            <dd class="flex items-start gap-1 min-w-0 mb-2 sm:mb-0">
              <span class="wrap-anywhere">{{ value }}</span>
              <UButton
                v-if="isCopyable"
                icon="i-heroicons-document-duplicate"
                color="neutral"
                variant="ghost"
                size="xs"
                class="-my-0.5"
                :aria-label="`${$t('transactionHistory.copy')}: ${$t(`transactionHistory.details.${label}`)}`"
                @click="copy(value)"
              />
            </dd>
          </template>
        </dl>
        <div v-if="transaction.hash" class="flex flex-wrap gap-2">
          <UButton :to="`${THORCHAIN_EXPLORER_URL}/tx/${transaction.hash}`" target="_blank" external color="neutral" variant="subtle" size="sm" trailing-icon="i-heroicons-arrow-top-right-on-square">
            {{ $t('transactionHistory.explorer') }}
          </UButton>
          <UButton v-if="transaction.status === 'pending'" :to="`${THORCHAIN_TRACKER_URL}/${transaction.hash}`" target="_blank" external color="neutral" variant="subtle" size="sm" trailing-icon="i-heroicons-arrow-top-right-on-square">
            {{ $t('memoless.track') }}
          </UButton>
        </div>
      </div>
    </template>
  </UCollapsible>
</template>
