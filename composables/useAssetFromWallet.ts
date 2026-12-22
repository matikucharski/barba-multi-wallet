import type { AnyAsset } from '@xchainjs/xchain-util';
import type { Ref } from 'vue';

/**
 * Passes the asset chosen in the wallet panel to the form: when the form opens and also when it is already opened,
 * because the panel can be used on every page.
 * Choices made while a transaction is being sent are ignored, values of the form are still in use then.
 */
export function useAssetFromWallet<T extends AnyAsset>(chosenAsset: Ref<T | null>, isSending: Ref<boolean>, selectAsset: (asset: T) => void) {
  watch(chosenAsset, (asset) => {
    if (asset && !isSending.value) {
      selectAsset(asset);
    }
  }, { immediate: true });
}
