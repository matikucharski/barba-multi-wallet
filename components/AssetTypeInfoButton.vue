<script setup lang="ts">
import { type AnyAsset, isSecuredAsset, isTradeAsset } from '@xchainjs/xchain-util';

// Info icon which explains trade and secured assets. For other assets only the slot content is rendered
interface Props {
  asset?: AnyAsset;
}
const props = defineProps<Props>();

const isInfoModalOpened = ref(false);
const labelKey = computed(() => {
  if (!props.asset) {
    return null;
  }
  if (isTradeAsset(props.asset)) {
    return 'assetTypeInfo.aboutTrade';
  }
  return isSecuredAsset(props.asset) ? 'assetTypeInfo.aboutSecured' : null;
});
</script>

<template>
  <slot v-if="!labelKey" />
  <template v-else>
    <UButton
      color="neutral"
      variant="ghost"
      size="sm"
      class="px-1.5 -my-1.5 -ms-1.5"
      trailing-icon="i-heroicons-information-circle"
      aria-haspopup="dialog"
      :aria-label="$t(labelKey)"
      @click="isInfoModalOpened = true"
    >
      <slot />
    </UButton>
    <LazyModalsAssetTypeInfo v-if="isInfoModalOpened" v-model:is-open="isInfoModalOpened" :asset="props.asset" />
  </template>
</template>
