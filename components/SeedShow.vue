<script setup lang="ts">

interface Props {
  seed: string
}
const props = defineProps<Props>();

const seedArray = computed(() => props.seed.split(' '));
</script>

<template>
  <div class="flex flex-row flex-wrap sm:flex-nowrap justify-between mb-5">
    <UBadge v-for="index in 6" :key="index" color="neutral" size="lg" variant="subtle">
      {{ index }}. {{ seedArray[index - 1] }}
    </UBadge>
  </div>
  <div class="flex flex-row flex-wrap sm:flex-nowrap justify-between">
    <UBadge v-for="index in 6" :key="index" color="neutral" size="lg" variant="subtle">
      {{ index + 6 }}. {{ seedArray[index + 6 - 1] }}
    </UBadge>
  </div>
</template>

<style scoped>

</style>