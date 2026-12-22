<script setup lang="ts">
import { getAddressFromQrCode } from '~/util/qrCode';

// Address field with a button which scans the address from a QR code
interface Props {
  disabled?: boolean;
}
defineOptions({ inheritAttrs: false });
defineProps<Props>();
const address = defineModel<string>({ required: true });

const isQrCodeModalOpened = ref(false);
</script>

<template>
  <UInput
    v-bind="$attrs"
    v-model="address"
    type="text"
    size="xl"
    autocomplete="off"
    class="w-full"
    :disabled="disabled"
  >
    <template #trailing>
      <UButton
        color="neutral"
        variant="link"
        icon="i-heroicons-qr-code"
        size="xs"
        :aria-label="$t('scanQr')"
        :title="$t('scanQr')"
        :disabled="disabled"
        @click="isQrCodeModalOpened = true"
      />
    </template>
  </UInput>
  <LazyModalsScanQr v-if="isQrCodeModalOpened" v-model:is-open="isQrCodeModalOpened" @qr-scanned="text => address = getAddressFromQrCode(text)" />
</template>
