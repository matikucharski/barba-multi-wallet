<script setup lang="ts">
import { type AnyAsset, AssetType } from '@xchainjs/xchain-util';
import { toCanvas } from 'qrcode';
import { getChainForAsset } from '~/util';
import { copyToClipboard } from '~/util/fileUtils';
import { useAppStore } from '~/stores/appStore';

const appStore = useAppStore();
const walletStore = useWalletStore();
const toast = useToast();
const isOpen = defineModel('isOpen', { required: true }) as Ref<boolean>;
interface Props {
  asset?: AnyAsset;
}
const props = defineProps<Props>();

const qrCanvas = ref(null);

const assetAddress = ref('');

onMounted(() => {
  appStore.$patch({ isQrCodeLoading: false });
});

watchEffect(() => {
  if (qrCanvas.value && props.asset) {
    const address = walletStore.getAddressForAsset(props.asset);
    assetAddress.value = address;
    toCanvas(qrCanvas.value, address, { errorCorrectionLevel: 'Q' }, function (error) {
      if (error) {
        // eslint-disable-next-line no-console
        console.error(error);
      }
    });
  } else {
    assetAddress.value = '';
  }
});
</script>

<template>
  <UModal v-model:open="isOpen" :ui="{ footer: 'justify-center' }">
    <template #title>
      Address for {{ getChainForAsset(asset) }} chain
      {{ asset.ticker }}
      <UBadge v-if="asset && asset.type === AssetType.SYNTH" color="info" variant="soft" size="sm">
        synth
      </UBadge>
      <UBadge v-if="asset && asset.type === AssetType.TRADE" color="primary" variant="soft" size="sm">
        trade
      </UBadge>
    </template>
    <template #body>
      <canvas ref="qrCanvas" class="mx-auto qr-canvas-sizes" />
    </template>
    <template #footer>
      <span class="truncate align-text-bottom text-xs md:text-base">{{ assetAddress }}</span>
      <UButton
        size="sm"
        icon="i-heroicons-document-duplicate"
        square
        variant="ghost"
        :title="$t('copyAddress')"
        @click="() => { copyToClipboard(assetAddress); toast.add({ color: 'success', title: 'Copied', duration: 2000 }); }"
      />
    </template>
  </UModal>
</template>

<style scoped>
  .qr-canvas-sizes {
    min-width: 250px;
    min-height: 250px;
    max-width: 290px;
    max-height: 290px;
  }
</style>
