<script setup lang="ts">
import type { AnyAsset } from '@xchainjs/xchain-util';
import type { ModelRef } from 'vue';

interface Props {
  outputAsset?: AnyAsset;
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const props = defineProps<Props>();

const address = defineModel('address', { required: true }) as ModelRef<string>;
const error = defineModel('error', { required: true }) as ModelRef<string>;
const editMode = ref(false);

function saveAddress() {
  editMode.value = false;
  error.value = null;
}
</script>

<template>
  <UFormGroup :label="$t('destinationAddress')" :error="error">
    <UInput
      v-model.lazy="address"
      type="text"
      size="xl"
      autocomplete="off"
      :disabled="!editMode"
      :ui="{ icon: { trailing: { pointer: '' } } }"
      class="pr-2"
      @keydown.enter="saveAddress"
    >
      <template #trailing>
        <UButton 
          v-if="editMode"
          square
          color="primary"
          size="xs"
          variant="ghost"
          icon="i-heroicons-check-16-solid"
          @click="saveAddress"
        />
        <UButton
          v-else
          square
          color="primary"
          size="xs"
          variant="ghost"
          icon="i-heroicons-pencil-square"
          :disabled="!outputAsset"
          @click="editMode = true"
        />
      </template>
    </UInput>
  </UFormGroup>
</template>

<style scoped>

</style>