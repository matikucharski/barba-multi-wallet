<script setup lang="ts">
import { decryptFromKeystore } from '@xchainjs/xchain-crypto';
import type { FormError, FormSubmitEvent } from '@nuxt/ui';
import { readKeystoreFile } from '~/util/fileUtils';

const { t } = useI18n();

interface KeystoreFormType {
  keystore: string,
  password: string
}
const toast = useToast();
const walletStore = useWalletStore();
const poolsStore = usePoolsStore();

const keystoreFile = ref<File | null>(null);

const state = reactive({
  keystore: undefined,
  password: undefined
});
const form = ref();
const isLoading = ref(false);

const validate = (state: any): FormError[] => {
  const errors = [];
  if (!state.keystore) { errors.push({ name: 'keystore', message: t('required') }); }
  if (!state.password) { errors.push({ name: 'password', message: t('required') }); }
  return errors;
};

// the form state only tracks the file name, the File itself is kept in keystoreFile
watch(keystoreFile, (file) => {
  state.keystore = file?.name;
});

// const togglePasswordVisibility = (node: any, _e: any) => {
//   node.props.suffixIcon = node.props.suffixIcon === 'eye' ? 'eyeClosed' : 'eye';
//   node.props.type = node.props.type === 'password' ? 'text' : 'password';
// };
async function decryptKeystore(event: FormSubmitEvent<KeystoreFormType>) {
  isLoading.value = true;
  const password = event.data.password;
  const keystoreFileObject = keystoreFile.value;
  if (keystoreFileObject && (keystoreFileObject.type === 'text/plain' || keystoreFileObject.type === 'application/json')) {
    try {
      const keystore = await readKeystoreFile(keystoreFileObject);
      try {
        const seed = await decryptFromKeystore(keystore, password);
        await walletStore.fetchSupportedAddresses(seed);
        walletStore.getAffiliateFeeDiscount().then(() => {
          // eslint-disable-next-line no-console
          console.log('Fetched address data');
        });
        poolsStore.fetchInactivePools();
        await walletStore.purgeAllClients();
        walletStore.fetchAllBalances().catch((err) => {
          // eslint-disable-next-line no-console
          console.log('Error fetching balance =>', err);
        });
        walletStore.$patch({
          keystore,
          isSignedIn: true
        });
        await navigateTo('/swap');
      } catch (err: Error | any) {
        form.value.setErrors([{ name: 'password', message: t('errors.invalidPassword') }]);
      } finally {
        isLoading.value = false;
      }
    } catch (err: Error | any) {
      form.value.setErrors([{ name: 'keystore', message: `${t('errors.keystoreCorrupted')}. Error: ${err?.message}` }]);
      toast.add({ title: `${t('errors.keystoreCorrupted')}. Error: ${err?.message}`, color: 'error' });
    } finally {
      isLoading.value = false;
    }
  } else {
    form.value.setErrors([{ name: 'keystore', message: `${t('errors.wrongKeystoreType')}.` }]);
    toast.add({ title: `${t('errors.wrongKeystoreType')}.`, color: 'error' });
    isLoading.value = false;
  }
  return true;
}
</script>

<template>
  <UForm
    ref="form"
    class="space-y-4"
    :validate="validate"
    :state="state"
    @submit="decryptKeystore"
  >
    <UFormField size="xl" label="Keystore" name="keystore">
      <UFileUpload v-model="keystoreFile" accept=".txt,.json" layout="list" :label="$t('chooseKeystore')" description=".json / .txt" class="w-full" />
    </UFormField>

    <UFormField size="xl" :label="$t('password')" name="password">
      <UInput v-model="state.password" type="password" class="w-full" />
    </UFormField>

    <UButton size="xl" type="submit" :loading="isLoading" :disabled="isLoading">
      {{ $t('submit') }}
    </UButton>

    <UButton
      size="md"
      color="secondary"
      type="button"
      variant="link"
      to="/create"
    >
      {{ $t('createWallet') }}
    </UButton>
  </UForm>
</template>

<style scoped>

</style>