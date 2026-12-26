<script setup lang="ts">
import { decryptFromKeystore } from '@xchainjs/xchain-crypto';
import type { ModelRef } from 'vue';

const walletStore = useWalletStore();

const isOpen = defineModel('isOpen', { required: true }) as ModelRef<boolean>;
const isLoading = defineModel('isLoading', { required: true }) as ModelRef<boolean>;

const password = ref('');
const error = ref(null);
const emit = defineEmits(['confirm']);

watch(isOpen, (newValue) => {
  if (newValue === false) {
    password.value = ''; // reset password value on closed
  }
});

async function decryptKeystore() {
  if (isLoading.value) {
    return; // Enter pressed again would send the transaction twice
  }
  isLoading.value = true;
  error.value = null;
  const keystore = walletStore.keystore;
  try {
    const seed = await decryptFromKeystore(keystore, password.value);
    emit('confirm', seed);
  } catch (err: Error | any) {
    error.value = err.message;
    isLoading.value = false;
  }
}
</script>

<template>
  <UModal v-model:open="isOpen" title="Please provide password">
    <template #body>
      <UFormField size="xl" :label="$t('password')" name="password" :error="error">
        <UInput v-model="password" type="password" class="w-full" autofocus @keyup.enter="decryptKeystore" />
      </UFormField>
    </template>
    <template #footer>
      <UButton size="xl" :loading="isLoading" :disabled="isLoading" @click="decryptKeystore">
        {{ $t('submit') }}
      </UButton>
    </template>
  </UModal>
</template>

<style scoped>

</style>