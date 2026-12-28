<script setup lang="ts">
// Compact card with icon, title, description and action buttons (replaces UDashboardCard from Nuxt UI Pro v1)
interface Props {
  description?: string;
}
withDefaults(defineProps<Props>(), {
  description: undefined
});
</script>

<template>
  <div class="flex items-center justify-between gap-3 rounded-lg border border-default bg-default p-4">
    <div class="flex items-center gap-3 min-w-0">
      <slot name="icon" />
      <div class="min-w-0">
        <p class="flex items-center gap-1.5 font-semibold text-highlighted">
          <slot name="title" />
        </p>
        <p v-if="description" class="text-sm text-muted truncate">
          {{ description }}
        </p>
        <slot name="details" />
      </div>
    </div>
    <div v-if="$slots.links" class="flex items-center gap-1 shrink-0">
      <slot name="links" />
    </div>
  </div>
</template>
