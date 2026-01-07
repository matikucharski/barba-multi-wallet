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
  <UModal v-model="isOpen">
    <UCard :ui="{ ring: '', divide: 'divide-y divide-gray-100 dark:divide-gray-800', footer: { base: 'text-center'} }">
      <template #header>
        <div class="flex items-center justify-between">
          <h2 class="text-lg">
            Address for {{ getChainForAsset(asset) }} chain
            {{ asset.ticker }}
            <UBadge v-if="asset && asset.type === AssetType.SYNTH" color="sky" variant="soft" size="xs">
              synth
            </UBadge>
            <UBadge v-if="asset && asset.type === AssetType.TRADE" color="primary" variant="soft" size="xs">
              trade
            </UBadge>
          </h2>
          <UButton color="gray" variant="ghost" icon="i-heroicons-x-mark-20-solid" class="-my-1" @click="isOpen = false" />
        </div>
      </template>

      <canvas ref="qrCanvas" class="mx-auto qr-canvas-sizes" />

      <template #footer>
        <span class="truncate align-text-bottom text-xs md:text-base">{{ assetAddress }}</span>
        <UButton
          size="sm"
          icon="i-heroicons-document-duplicate"
          square
          variant="ghost"
          :title="$t('copyAddress')"
          @click="()=> { copyToClipboard(assetAddress); toast.add({ color: 'green', title: 'Copied', timeout: 2000 }); }"
        />
      </template>
    </UCard>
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