import { useWalletStore } from '~/stores/wallet';

const authStore = useWalletStore();
export default defineNuxtRouteMiddleware((_to, _from) => {
  if (!authStore.isSignedIn) {
    return navigateTo('/');
  }
});