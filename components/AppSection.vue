<script setup lang="ts">
// Section heading with optional icon, description and action buttons (replaces UDashboardSection from Nuxt UI Pro v1)
interface Props {
  title?: string;
  description?: string;
  orientation?: 'vertical' | 'horizontal';
}
withDefaults(defineProps<Props>(), {
  title: undefined,
  description: undefined,
  orientation: 'vertical'
});
</script>

<template>
  <div class="flex gap-4" :class="orientation === 'horizontal' ? 'flex-col lg:flex-row lg:items-start' : 'flex-col'">
    <div class="flex items-center justify-between gap-4 flex-wrap" :class="orientation === 'horizontal' ? 'lg:w-1/3' : ''">
      <div class="flex items-center gap-2 min-w-0">
        <slot name="icon" />
        <div class="min-w-0">
          <p v-if="title" class="font-semibold text-highlighted">
            {{ title }}
          </p>
          <p v-if="description" class="text-sm text-muted">
            {{ description }}
          </p>
        </div>
      </div>
      <div v-if="$slots.links" class="flex items-center gap-1.5 shrink-0">
        <slot name="links" />
      </div>
    </div>
    <div v-if="$slots.default" class="flex-1 min-w-0">
      <slot />
    </div>
  </div>
</template>
