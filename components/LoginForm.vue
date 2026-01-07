<script setup lang="ts">
import type { FormError, FormSubmitEvent, Form } from '#ui/types';
import { decryptFromKeystore } from '@xchainjs/xchain-crypto';

// const toast = useToast();
const walletStore = useWalletStore();
const { t } = useI18n();

interface KeystoreFormType {
  password: string
}

const isLoading = ref(false);
const state = reactive({
  password: undefined
});
const form = ref<Form<KeystoreFormType>>();

const validate = (state: any): FormError[] => {
  const errors = [];
  if (!state.password) { errors.push({ path: 'password', message: t('required') }); }
  return errors;
};

async function login(event: FormSubmitEvent<KeystoreFormType>) {
  isLoading.value = true;
  const password = event.data.password;
  try {
    const seed = await decryptFromKeystore(walletStore.keystore, password);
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
      isSignedIn: true
    });
    await navigateTo('/swap');
  } catch (err: Error | any) {
    form.value.setErrors([{ path: 'password', message: t('errors.invalidPassword') }]);
  } finally {
    isLoading.value = false;
  }
}

function forgetWallet() {
  walletStore.forgetWallet();
}
</script>

<template>
  <UForm
    ref="form"
    v-model="state"
    class="space-y-4"
    :validate="validate"
    :state="state"
    @submit="login"
  >
    <UFormGroup size="xl" :label="$t('password')" name="password">
      <UInput v-model="state.password" type="password" />
    </UFormGroup>

    <div class="flex items-center space-x-2">
      <UButton size="xl" type="submit" :loading="isLoading" :disabled="isLoading">
        {{ $t('submit') }}
      </UButton>

      <UButton
        size="xl"
        color="amber"
        type="button"
        :loading="isLoading"
        :disabled="isLoading"
        @click="forgetWallet"
      >
        {{ $t('forgetWallet') }}
      </UButton>
    </div>
  </UForm>
</template>

<style scoped>

</style>