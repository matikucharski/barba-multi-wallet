<script setup lang="ts">
const isInfoModalOpened = ref(false);
</script>

<template>
  <UButton
    color="primary"
    variant="link"
    size="sm"
    class="p-0"
    icon="i-heroicons-information-circle"
    aria-haspopup="dialog"
    data-test="memoless-info"
    :label="$t('memoless.info.question')"
    @click="isInfoModalOpened = true"
  />
  <LazyModalsMemolessInfo v-if="isInfoModalOpened" v-model:is-open="isInfoModalOpened" />
</template>
