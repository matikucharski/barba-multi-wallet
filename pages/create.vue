<script setup lang="ts">

</script>

<template>
  <UContainer>
    <UPage class="max-w-2xl mx-auto">
      <UPageHeader
        :headline="$t('register')"
        :title="$t('registerTitle')"
        :description="$t('registerDescription')"
      />
      <UPageBody>
        <CreateKeystore />
      </UPageBody>
    </UPage>
  </UContainer>
</template>

<style scoped>

</style>