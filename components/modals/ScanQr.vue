<script setup lang="ts">
import QrScanner from 'qr-scanner';
import { type ModelRef, onBeforeUnmount } from 'vue';

const isOpen = defineModel('isOpen', { required: true }) as ModelRef<boolean>;
const emit = defineEmits(['qrScanned']);

const videoRef = ref(null);
const availableCameras = ref([]);
const selectedCamera = ref(null);
let qrScanner = null as null | QrScanner;

watchEffect(async () => {
  if (videoRef.value) {
    const cameras = await QrScanner.listCameras(true);
    availableCameras.value = cameras;
    const defaultCameraId = cameras?.[0]?.id || 'environment';
    selectedCamera.value = defaultCameraId;
    qrScanner = new QrScanner(
      videoRef.value,
      (result) => {
        if (result) {
          emit('qrScanned', result.data);
          navigator.vibrate?.(200); // not available in Safari
          qrScanner.stop();
          isOpen.value = false;
        }
      },
      { returnDetailedScanResult: true, highlightCodeOutline: true, highlightScanRegion: true, maxScansPerSecond: 6, preferredCamera: defaultCameraId }
    );
    qrScanner.start().then((_res) => {
      // eslint-disable-next-line no-console
      console.log('started qr scanner', new Date());
    });
  }
});

function setCamera() {
  qrScanner.setCamera(selectedCamera.value || 'environment');
}

onBeforeUnmount(() => {
  if (qrScanner) {
    qrScanner.stop();
    qrScanner.destroy();
    qrScanner = null;
  }
});
</script>

<template>
  <UModal v-model:open="isOpen" :title="$t('scanQr')">
    <template #body>
      <video ref="videoRef" />
    </template>
    <template #footer>
      <USelect
        v-if="availableCameras.length"
        v-model="selectedCamera"
        :items="availableCameras"
        value-key="id"
        class="flex-1 min-w-0"
        @update:model-value="setCamera"
      />
      <UButton size="xl" @click="isOpen=false">
        {{ $t('close') }}
      </UButton>
    </template>
  </UModal>
</template>

<style scoped>

</style>