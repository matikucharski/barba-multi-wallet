<script setup lang="ts">
const DOCS_URL = 'https://dev.thorchain.org/swap-guide/memoless-swaps.html';

const isOpen = defineModel('isOpen', { required: true }) as Ref<boolean>;
const { t } = useI18n();

const steps = computed(() => [
  { key: 'note', icon: 'i-heroicons-pencil-square' },
  { key: 'number', icon: 'i-heroicons-ticket' },
  { key: 'send', icon: 'i-heroicons-paper-airplane' },
  { key: 'swap', icon: 'i-heroicons-arrows-right-left' }
].map(({ key, icon }) => ({ key, icon, title: t(`memoless.info.steps.${key}.title`), description: t(`memoless.info.steps.${key}.description`) })));

const questions = computed(() => ['cost', 'wallets', 'amount', 'price', 'late', 'unused', 'closed', 'tokens'].map(key => ({
  question: t(`memoless.info.questions.${key}.question`),
  answer: t(`memoless.info.questions.${key}.answer`)
})));
</script>

<template>
  <!-- on phones a long header would be squeezed by the scrolled content -->
  <UModal v-model:open="isOpen" :title="$t('memoless.info.title')" :description="$t('memoless.info.description')" :ui="{ header: 'shrink-0', wrapper: 'pe-8' }">
    <template #body>
      <ol class="flex flex-col gap-3">
        <li v-for="(step, index) in steps" :key="step.key" class="flex gap-3 rounded-lg border border-default p-3 text-sm">
          <UIcon :name="step.icon" class="size-6 shrink-0 text-primary" />
          <div class="min-w-0">
            <p class="font-semibold text-highlighted">
              {{ index + 1 }}. {{ step.title }}
            </p>
            <p class="mt-1 text-muted">
              {{ step.description }}
            </p>
            <p v-if="step.key === 'send'" class="mt-2 rounded-md bg-primary/10 px-3 py-2" data-test="memoless-example">
              <span class="text-lg text-highlighted">10.000<b class="text-primary">20002</b> AVAX</span>
              <small class="block text-muted">{{ $t('memoless.info.example') }}</small>
            </p>
          </div>
        </li>
      </ol>

      <h3 class="mt-5 text-sm font-semibold text-highlighted">
        {{ $t('memoless.info.whatIf') }}
      </h3>
      <dl class="mt-1 text-sm">
        <div v-for="item in questions" :key="item.question" class="border-t border-default py-2 first:border-t-0">
          <dt>{{ item.question }}</dt>
          <dd class="text-muted">
            {{ item.answer }}
          </dd>
        </div>
      </dl>

      <UAlert
        class="mt-4"
        color="primary"
        variant="soft"
        icon="i-heroicons-light-bulb"
        :title="$t('memoless.info.advice')"
        :description="$t('memoless.info.adviceDescription')"
      />
      <p class="mt-4 text-xs text-muted">
        {{ $t('memoless.info.risk') }}
      </p>
      <p class="mt-2 text-xs text-muted">
        {{ $t('assetTypeInfo.learnMore') }}
        <ULink :to="DOCS_URL" target="_blank" class="text-primary underline">
          {{ $t('memoless.info.docs') }}
        </ULink>
      </p>
    </template>
  </UModal>
</template>
