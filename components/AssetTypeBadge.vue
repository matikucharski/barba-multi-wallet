<script setup lang="ts">
import { AssetType } from '@xchainjs/xchain-util';

// Marks assets which are not kept on their own chain, nothing is rendered for the regular L1 assets
interface Props {
  type?: AssetType;
}
const props = defineProps<Props>();

const badges = {
  [AssetType.SYNTH]: { label: 'synth', color: 'info' },
  [AssetType.TRADE]: { label: 'trade', color: 'primary' },
  [AssetType.SECURED]: { label: 'secured', color: 'warning' }
} as const;
const badge = computed(() => badges[props.type as keyof typeof badges]);
</script>

<template>
  <UBadge v-if="badge" :color="badge.color" variant="soft" size="sm">
    {{ badge.label }}
  </UBadge>
</template>
