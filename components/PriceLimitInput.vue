<script setup lang="ts">
import { isPriceLimitValid, MAX_PRICE_LIMIT, MIN_PRICE_LIMIT, PRICE_LIMIT_PRESETS } from '~/util/priceLimit';

interface Props {
  disabled?: boolean;
}
const props = defineProps<Props>();
/** Percent, it is an empty text when the input is cleared */
const percent = defineModel<number>({ required: true });
</script>

<template>
  <UFormField
    :label="$t('priceLimit.label')"
    :description="$t('priceLimit.description')"
    :error="isPriceLimitValid(percent) ? undefined : `${MIN_PRICE_LIMIT} – ${MAX_PRICE_LIMIT} %`"
  >
    <div class="flex flex-wrap gap-2" data-test="price-limit">
      <UButton
        v-for="preset in PRICE_LIMIT_PRESETS"
        :key="preset"
        size="xl"
        :color="percent === preset ? 'primary' : 'neutral'"
        :variant="percent === preset ? 'soft' : 'outline'"
        :aria-pressed="percent === preset"
        :disabled="props.disabled"
        @click="percent = preset"
      >
        {{ preset }}%
      </UButton>
      <UInput v-model.number="percent" type="number" :min="MIN_PRICE_LIMIT" :max="MAX_PRICE_LIMIT" step="0.1" size="xl" class="w-28" :disabled="props.disabled">
        <template #trailing>
          %
        </template>
      </UInput>
    </div>
  </UFormField>
</template>
