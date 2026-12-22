<script setup lang="ts">
import type { MemolessSwapStatus } from '~/types';

interface Props {
  status: MemolessSwapStatus;
}
defineProps<Props>();

const colors = {
  registering: 'neutral',
  waiting: 'warning',
  swapping: 'info',
  done: 'success',
  refunded: 'warning',
  expired: 'neutral',
  failed: 'error'
} as const;
</script>

<template>
  <UBadge :color="colors[status]" variant="subtle">
    {{ $t(`memoless.status.${status}`) }}
  </UBadge>
</template>
