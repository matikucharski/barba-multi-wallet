<script setup lang="ts">
import { assetFromStringEx } from '@xchainjs/xchain-util';
import { toString as toQrCode } from 'qrcode';
import { THORCHAIN_TRACKER_URL } from '~/api/thorchainEndpoints';
import type { MemolessSwap } from '~/types';
import { copyToClipboard } from '~/util/fileUtils';
import { getNetworkName } from '~/util/memolessAssets';
import { formatAmount, formatDepositAmount, isDifferentDeposit, type MemolessDeposit } from '~/util/memolessSwap';
import { getMetaMaskLink, getPaymentLink } from '~/util/paymentLinks';

const REFRESH_INTERVAL_MS = 10_000;

interface Props {
  swap: MemolessSwap;
}
type QrCodeType = 'address' | 'payment' | 'metamask';
interface QrCode {
  type: QrCodeType;
  text: string;
  image: string;
}
const props = defineProps<Props>();

const memolessStore = useMemolessStore();
const thorchainStatusStore = useThorchainStatusStore();
const { isStalled } = storeToRefs(thorchainStatusStore);
const toast = useToast();
const { t, locale } = useI18n();
const { getErrorMessage } = useMemolessError();

const deposit = shallowRef(null as MemolessDeposit | null);
const qrCodes = shallowRef([] as QrCode[]);
const qrCodeType = ref('address' as QrCodeType);
const error = ref('');
let isRefreshing = false;
let timer: ReturnType<typeof setInterval>;

const fromAsset = computed(() => assetFromStringEx(props.swap.fromAsset));
const toAsset = computed(() => assetFromStringEx(props.swap.toAsset));
const depositAmount = computed(() => formatDepositAmount(fromAsset.value, deposit.value.amount));
const metaMaskLink = computed(() => getMetaMaskLink(fromAsset.value, deposit.value));
const qrCode = computed(() => qrCodes.value.find(({ type }) => type === qrCodeType.value));
const qrCodeTypes = computed(() => qrCodes.value.map(({ type }) => ({ value: type, label: t(`memoless.qr.types.${type}`) })));
const deadline = computed(() => new Date(deposit.value.deadline).toLocaleString(locale.value, { dateStyle: 'medium', timeStyle: 'short' }));
const warnings = computed(() => ['exactAmount', 'noExchange', 'noContract', 'once'].map(key => t(`memoless.warnings.${key}`)));

/** Not every kind of a code is possible for every coin. */
function createQrCodes(confirmedDeposit: MemolessDeposit) {
  const codes: [QrCodeType, string | null][] = [
    ['address', confirmedDeposit.address],
    ['payment', getPaymentLink(fromAsset.value, confirmedDeposit)],
    ['metamask', getMetaMaskLink(fromAsset.value, confirmedDeposit)]
  ];
  return Promise.all(codes.filter(([, text]) => text).map(async ([type, text]) => {
    const svg = await toQrCode(text, { type: 'svg', errorCorrectionLevel: 'M' });
    return { type, text, image: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` };
  }));
}

/** Details of the deposit stay on the screen only as long as THORChain confirms them. */
async function refresh() {
  if (isRefreshing) {
    return;
  }
  isRefreshing = true;
  if (props.swap.status === 'waiting') {
    thorchainStatusStore.fetchStatus(); // this screen can stay open for long. The store skips it when the status is still fresh
  }
  try {
    await memolessStore.refreshSwap(props.swap);
    const confirmedDeposit = props.swap.status === 'waiting' ? await memolessStore.getDeposit(props.swap) : null;
    qrCodes.value = confirmedDeposit ? await createQrCodes(confirmedDeposit) : [];
    deposit.value = confirmedDeposit;
    error.value = '';
  } catch (err) {
    deposit.value = null;
    error.value = getErrorMessage(err);
  } finally {
    isRefreshing = false;
  }
}

function copy(text: string) {
  copyToClipboard(text);
  toast.add({ color: 'success', title: t('memoless.copied'), duration: 2000 });
}

onMounted(() => {
  refresh();
  timer = setInterval(refresh, REFRESH_INTERVAL_MS);
});
onUnmounted(() => clearInterval(timer));
</script>

<template>
  <UCard>
    <template #header>
      <div class="flex items-center justify-between gap-2">
        <span class="font-medium">{{ formatAmount(swap.amount) }} {{ fromAsset.ticker }} → {{ toAsset.ticker }}</span>
        <MemolessStatusBadge :status="swap.status" />
      </div>
    </template>

    <div v-if="deposit" class="flex flex-col gap-5" data-test="deposit">
      <!-- the details stay, because coins sent now are not lost, they only wait -->
      <PausedActionAlert
        v-if="isStalled"
        action="memoless"
        :title="$t('memoless.depositStopped.title')"
        :description="$t('memoless.depositStopped.description')"
        data-test="deposit-stopped"
      />
      <p>{{ $t('memoless.depositDescription', { asset: fromAsset.ticker, network: getNetworkName(fromAsset) }) }}</p>
      <UFormField :label="$t('memoless.exactAmount')" size="xl">
        <div class="flex items-center gap-1">
          <span class="text-xl break-all" data-test="deposit-amount">{{ depositAmount.start }}<b class="text-primary">{{ depositAmount.reference }}</b> {{ fromAsset.ticker }}</span>
          <UButton icon="i-heroicons-document-duplicate" variant="ghost" size="sm" :title="$t('memoless.copyAmount')" :aria-label="$t('memoless.copyAmount')" @click="copy(depositAmount.text)" />
        </div>
      </UFormField>
      <UFormField :label="$t('memoless.depositAddress', { network: getNetworkName(fromAsset) })" size="xl">
        <div class="flex items-center gap-1">
          <span class="break-all" data-test="deposit-address">{{ deposit.address }}</span>
          <UButton icon="i-heroicons-document-duplicate" variant="ghost" size="sm" :title="$t('copyAddress')" :aria-label="$t('copyAddress')" @click="copy(deposit.address)" />
        </div>
      </UFormField>
      <div class="flex flex-col items-center gap-2 text-center">
        <UTabs v-if="qrCodeTypes.length > 1" v-model="qrCodeType" :items="qrCodeTypes" :content="false" size="sm" class="w-full max-w-sm" :aria-label="$t('memoless.qr.label')" data-test="qr-types" />
        <img :src="qrCode.image" :alt="qrCode.text" class="size-60 rounded bg-white" data-test="qr-code">
        <small class="text-muted" data-test="qr-hint">{{ $t(`memoless.qr.hints.${qrCodeType}`, { amount: `${depositAmount.text} ${fromAsset.ticker}` }) }}</small>
      </div>
      <div v-if="metaMaskLink" class="flex-col items-center gap-2 text-center" :class="qrCodeType === 'metamask' ? 'flex' : 'hidden pointer-coarse:flex'" data-test="metamask">
        <!-- the link works only on a phone, on a computer it leads to the download page of MetaMask -->
        <UButton :to="metaMaskLink" target="_self" rel="noopener noreferrer" icon="i-heroicons-arrow-top-right-on-square" variant="outline" size="lg" class="hidden pointer-coarse:inline-flex" data-test="open-metamask">
          {{ $t('memoless.metaMask.open') }}
        </UButton>
        <small class="text-muted">
          {{ $t('memoless.metaMask.amountHint', { amount: `${depositAmount.text} ${fromAsset.ticker}` }) }}
          <template v-if="fromAsset.chain !== 'ETH'">{{ $t('memoless.metaMask.networkHint', { network: getNetworkName(fromAsset) }) }}</template>
        </small>
      </div>
      <UAlert color="info" variant="soft" icon="i-heroicons-clock" :title="$t('memoless.sendBefore', { time: deadline })" :description="$t('memoless.sendBeforeDescription')" />
      <UAlert color="warning" variant="outline" icon="i-heroicons-exclamation-triangle" :title="$t('memoless.warnings.title')">
        <template #description>
          <ul class="list-disc ps-4 flex flex-col gap-1">
            <li v-for="warning in warnings" :key="warning">
              {{ warning }}
            </li>
          </ul>
        </template>
      </UAlert>
      <p class="text-muted text-sm">
        {{ $t('memoless.afterSending') }}
      </p>
    </div>
    <div v-else class="flex flex-col gap-3">
      <p v-if="!error" data-test="status">
        {{ $t(`memoless.statusDescription.${swap.status}`) }}
      </p>
      <p v-if="swap.output">
        {{ $t('memoless.output', { amount: formatAmount(swap.output), asset: toAsset.ticker }) }}
      </p>
      <p v-if="swap.isPartlyRefunded">
        {{ $t('memoless.partlyRefunded') }}
      </p>
      <UProgress v-if="!error && ['registering', 'waiting', 'swapping'].includes(swap.status)" animation="carousel" />
    </div>
    <UAlert v-if="error" color="error" variant="outline" icon="i-heroicons-exclamation-triangle" :title="error" data-test="deposit-error" />
    <UAlert
      v-if="isDifferentDeposit(swap)"
      color="error"
      variant="outline"
      icon="i-heroicons-exclamation-triangle"
      class="mt-3"
      :title="$t('memoless.differentDeposit', { amount: formatAmount(swap.depositAmount), asset: fromAsset.ticker })"
      :description="$t('memoless.differentDepositDescription')"
      data-test="different-deposit"
    />

    <template #footer>
      <dl class="flex flex-col gap-2 text-sm">
        <div>
          <dt class="text-muted">
            {{ $t('destinationAddress') }} ({{ getNetworkName(toAsset) }})
          </dt>
          <dd class="break-all">
            {{ swap.destinationAddress }}
          </dd>
        </div>
        <div>
          <dt class="text-muted">
            {{ $t('swapSummary.atLeast') }}
          </dt>
          <dd>{{ formatAmount(swap.minOutput) }} {{ toAsset.ticker }}</dd>
        </div>
        <UButton v-if="swap.depositTxId" :to="`${THORCHAIN_TRACKER_URL}/${swap.depositTxId}`" target="_blank" variant="link" class="p-0 self-start">
          {{ $t('memoless.track') }}
        </UButton>
      </dl>
    </template>
  </UCard>
</template>
