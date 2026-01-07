<script setup lang="ts">
import { encryptToKeyStore, generatePhrase } from '@xchainjs/xchain-crypto';
import type { FormError, FormSubmitEvent } from '#ui/types';
import { copyToClipboard, saveBlob } from '~/util/fileUtils';

const { t } = useI18n();
const toast = useToast();
const isLoading = ref(false);
const seed = ref('');

const form = ref();
interface FormType {
  password: string,
  repeatPassword: string
}
const state = reactive({
  password: undefined,
  repeatPassword: undefined
});
const validate = (state: any): FormError[] => {
  const errors = [];
  if (!state.password) { errors.push({ path: 'password', message: t('required') }); }
  if (!state.repeatPassword) { errors.push({ path: 'repeatPassword', message: t('required') }); }
  if (state.password !== state.repeatPassword) {
    errors.push({ path: 'repeatPassword', message: t('passwordNotMatch') });
  }
  return errors;
};

const isDownloadKeystoreDisabled = computed(() => {
  return !!form?.value?.errors?.length || !state.repeatPassword;
});
onMounted(() => {
  seed.value = generatePhrase();
});
async function downloadKeystore (event: FormSubmitEvent<FormType>) {
  isLoading.value = true;
  const password = event.data.password;
  const confirmPassword = event.data.repeatPassword;
  if (password && confirmPassword && password === confirmPassword) {
    try {
      const keystore = await encryptToKeyStore(seed.value, password);
      const blob = new Blob([JSON.stringify(keystore, null, 2)], { type: 'application/json' });
      saveBlob(blob, 'keystore.json');
      navigateTo('/');
    } catch (err: Error | any) {
      // eslint-disable-next-line no-console
      console.error('encrypt keystore error', err);
      toast.add({ title: err.message, color: 'red' });
    } finally {
      isLoading.value = false;
    }
  } else {
    isLoading.value = false;
  }
}
</script>

<template>
  <UForm
    ref="form"
    v-model="state"
    class="space-y-4"
    :validate="validate"
    :state="state"
    @submit="downloadKeystore"
  >
    <UFormGroup size="xl" name="seed">
      <template #label>
        {{ $t('seedPhrase') }}

        <UButton
          class="m-0 p-0 align-text-bottom"
          color="gray"
          size="sm"
          icon="i-heroicons-document-duplicate"
          square
          variant="ghost"
          :title="$t('copySeed')"
          @click="()=> { copyToClipboard(seed); toast.add({ color: 'green', title: 'Copied', timeout: 2000 }); }"
        />
      </template>
      <UCard class="mb-3 mt-1">
        <SeedShow :seed="seed" />
      </UCard>
    </UFormGroup>
    <UFormGroup size="xl" :label="$t('password')" name="password">
      <UInput v-model="state.password" type="password" autocomplete="new-password" />
    </UFormGroup>

    <UFormGroup size="xl" :label="$t('repeatPassword')" name="repeatPassword">
      <UInput v-model="state.repeatPassword" type="password" autocomplete="new-password" />
    </UFormGroup>

    <UButton size="xl" type="submit" :loading="isLoading" :disabled="isLoading || isDownloadKeystoreDisabled">
      {{ $t('downloadKeystore') }}
    </UButton>

    <UButton
      variant="outline"
      class="ml-3"
      :trailing="false"
      size="xl"
      color="blue"
      type="button"
      to="/"
    >
      {{ $t('back') }}
    </UButton>
  </UForm>
</template>

<style scoped>

</style>