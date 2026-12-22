<script setup lang="ts">
import type { AnyAsset } from '@xchainjs/xchain-util';

// Explains why the asset can not be swapped. Nothing is rendered when its pool is active
interface Props {
  asset?: AnyAsset;
}
const props = defineProps<Props>();
const { isPoolInactive } = storeToRefs(usePoolsStore());
</script>

<template>
  <UAlert
    v-if="isPoolInactive(props.asset)"
    color="warning"
    variant="soft"
    icon="i-heroicons-pause-circle"
    :title="$t('inactivePool.title', { ticker: props.asset.ticker })"
    :description="$t('inactivePool.description', { ticker: props.asset.ticker })"
  />
</template>
