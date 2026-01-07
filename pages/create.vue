<script setup lang="ts">

</script>

<template>
  <UContainer>
    <UPage>
      <template #left />
      <UPageHeader
        :headline="$t('register')"
        :title="$t('registerTitle')"
        :description="$t('registerDescription')"
      />
      <UPageBody>
        <CreateKeystore />
      </UPageBody>
      <template #right />
    </upage>
  </UContainer>
</template>

<style scoped>

</style>