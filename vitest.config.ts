import { defineVitestConfig } from '@nuxt/test-utils/config';

export default defineVitestConfig({
  test: {
    // tests run inside a Nuxt runtime, so auto-imports, runtime config, Pinia and i18n work like in the app
    environment: 'nuxt',
    include: ['tests/**/*.spec.ts'],
    testTimeout: 20000,
    hookTimeout: 60000
  }
});
