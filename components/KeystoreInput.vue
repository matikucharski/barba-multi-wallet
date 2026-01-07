<script setup lang="ts">
import { decryptFromKeystore } from '@xchainjs/xchain-crypto';
import type { FormError, FormSubmitEvent } from '#ui/types';
import { readKeystoreFile } from '~/util/fileUtils';
const { t } = useI18n();

interface InputFileEvent extends Event {
  target: HTMLInputElement;
}

interface KeystoreFormType {
  keystore: string,
  password: string
}
const toast = useToast();
const walletStore = useWalletStore();

const keystoreFile = ref(null) as unknown as Ref<File>;

const state = reactive({
  keystore: undefined,
  password: undefined
});
const form = ref();
const isLoading = ref(false);

const validate = (state: any): FormError[] => {
  const errors = [];
  if (!state.keystore) { errors.push({ path: 'keystore', message: t('required') }); }
  if (!state.password) { errors.push({ path: 'password', message: t('required') }); }
  return errors;
};

function onKeystoreChange(event: InputFileEvent) {
  keystoreFile.value = event.target?.files?.[0];
}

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
        form.value.setErrors([{ path: 'password', message: t('errors.invalidPassword') }]);
      } finally {
        isLoading.value = false;
      }
    } catch (err: Error | any) {
      form.value.setErrors([{ path: 'keystore', message: `${t('errors.keystoreCorrupted')}. Error: ${err?.message}` }]);
      toast.add({ title: `${t('errors.keystoreCorrupted')}. Error: ${err?.message}`, color: 'red' });
    } finally {
      isLoading.value = false;
    }
  } else {
    form.value.setErrors([{ path: 'keystore', message: `${t('errors.wrongKeystoreType')}.` }]);
    toast.add({ title: `${t('errors.wrongKeystoreType')}.`, color: 'red' });
    isLoading.value = false;
  }
  return true;
}
</script>

<template>
  <UForm
    ref="form"
    v-model="state"
    class="space-y-4"
    :validate="validate"
    :state="state"
    @submit="decryptKeystore"
  >
    <UFormGroup size="xl" label="Keystore" name="keystore">
      <UInput v-model="state.keystore" type="file" accept=".txt,.json" @input="onKeystoreChange" />
    </UFormGroup>

    <UFormGroup size="xl" :label="$t('password')" name="password">
      <UInput v-model="state.password" type="password" />
    </UFormGroup>

    <UButton size="xl" type="submit" :loading="isLoading" :disabled="isLoading">
      {{ $t('submit') }}
    </UButton>

    <UButton
      size="md"
      color="blue"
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