<script setup lang="ts">
const { locale } = useI18n();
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
  <USelectMenu v-model="locale" value-attribute="id" :options="languageOptions" />
</template>

<style scoped>

</style>