<script setup lang="ts">
const { locale, setLocale } = useI18n();
const languageOptions = [
  {
    id: 'pl',
    label: 'PL'
    // icon: 'i-circle-flags-pl'
  },
  {
    id: 'en',
    label: 'EN'
    // icon: 'i-circle-flags-en'
  }
];

</script>

<template>
  <USelectMenu
    :model-value="locale"
    value-key="id"
    :items="languageOptions"
    :search-input="false"
    class="w-20"
    @update:model-value="(code: string) => setLocale(code as 'en' | 'pl')"
  />
</template>

<style scoped>

</style>