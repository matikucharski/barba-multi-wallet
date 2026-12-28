<script setup lang="ts">
import type { AnyAsset } from '@xchainjs/xchain-util';
import { getNetworkName } from '~/util/memolessAssets';
import type { ThorchainAction } from '~/util/thorchainStatus';

// Explains why the action is not possible now. Nothing is rendered when THORChain has not paused it for the asset
interface Props {
  action: Exclude<ThorchainAction, 'securedSwap' | 'tradeSwap'>;
  asset?: AnyAsset;
  /** Replace the default texts */
  title?: string;
  description?: string;
}
const props = defineProps<Props>();
const statusStore = useThorchainStatusStore();
const { isPaused, isStalled, isLoading, pausedChains } = storeToRefs(statusStore);
const { t } = useI18n();

const messages = {
  swap: 'swap',
  payout: 'payout',
  securedDeposit: 'deposit',
  tradeDeposit: 'deposit',
  securedWithdraw: 'withdraw',
  tradeWithdraw: 'withdraw',
  memoless: 'memoless'
} as const;

const defaultTexts = computed(() => {
  if (isStalled.value) {
    return { title: t('thorchainStatus.summary.stalled.title'), description: t('thorchainStatus.summary.stalled.description') };
  }
  const texts = { ticker: props.asset?.ticker, network: props.asset && getNetworkName(props.asset) };
  const message = `thorchainStatus.alerts.${messages[props.action]}`;
  // other types of the asset can be swapped when the pause does not concern its whole chain
  const isWholeChain = pausedChains.value.some(({ chain, paused }) => chain === props.asset?.chain && paused.includes('swap'));
  const description = props.action === 'swap' && !isWholeChain ? 'thorchainStatus.alerts.swap.singleAsset' : `${message}.description`;
  return { title: t(`${message}.title`, texts), description: t(description, texts) };
});
const actions = computed(() => [
  { label: t('thorchainStatus.checkAgain'), color: 'neutral' as const, variant: 'subtle' as const, loading: isLoading.value, onClick: () => statusStore.fetchStatus({ force: true }) },
  { label: t('thorchainStatus.title'), to: '/status', color: 'neutral' as const, variant: 'link' as const }
]);
</script>

<template>
  <UAlert
    v-if="isPaused(props.action, props.asset)"
    color="warning"
    variant="soft"
    icon="i-heroicons-pause-circle"
    :title="props.title ?? defaultTexts.title"
    :description="props.description ?? defaultTexts.description"
    :actions="actions"
  />
</template>
