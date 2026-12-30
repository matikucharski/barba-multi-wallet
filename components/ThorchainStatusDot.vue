<script setup lang="ts">
const { health } = storeToRefs(useThorchainStatusStore());

const colors = {
  working: 'bg-success',
  paused: 'bg-warning',
  unavailable: 'bg-error'
};
</script>

<template>
  <span
    v-if="health"
    class="inline-block size-2.5 shrink-0 rounded-full"
    :class="colors[health]"
    role="img"
    :aria-label="$t(`thorchainStatus.short.${health}`)"
    :title="$t(`thorchainStatus.short.${health}`)"
  />
</template>
