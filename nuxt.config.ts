// https://nuxt.com/docs/api/configuration/nuxt-config
import { nodePolyfills } from 'vite-plugin-node-polyfills';

export default defineNuxtConfig({
  ssr: false,
  app: {
    head: {
      title: 'Barba Wallet',
      meta: [
        { property: 'og:title', content: 'Barba Wallet' },
        { name: 'description', content: 'Twój klucz, twoje krypto' },
        { property: 'og:description', content: 'Twój klucz, twoje krypto' },
        { property: 'og:image', content: '/171923842_padded_logo.png' },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'Barba Wallet' },
        { name: 'twitter:title', content: 'Barba Wallet' },
        { name: 'twitter:description', content: 'Twój klucz, twoje krypto' },
        { name: 'twitter:image', content: '/171923842_padded_logo.png' },
        { name: 'twitter:card', content: 'summary' }
      ],
      script: [{ innerHTML: 'var exports = {};' }] // it makes possible to use crypto-browserify polyfill
    }
  },
  css: ['~/assets/css/main.css'],
  nitro: {
    preset: 'static'
  },
  compatibilityDate: '2026-12-01',
  devtools: { enabled: true },
  hooks: {
    // Node polyfills are needed by the crypto libraries in the browser bundle only.
    // Applied to the server build they would alias node built-ins (e.g. node:module) to empty mocks and break it.
    // Tests (Vitest) run in Node where the real built-ins are available, so they are skipped there as well.
    'vite:extendConfig'(config, { isClient }) {
      if (isClient && !process.env.VITEST) {
        config.plugins.push(nodePolyfills({
          globals: {
            Buffer: true, // can also be 'build', 'dev', or false
            global: true,
            process: true
          },
          exclude: ['buffer']
        }));
      }
    }
  },
  modules: [
    '@nuxt/ui',
    '@pinia/nuxt',
    'pinia-plugin-persistedstate/nuxt',
    '@nuxt/eslint',
    '@nuxtjs/i18n'
  ],
  eslint: {
    config: {
      stylistic: {
        semi: true,
        quotes: 'single',
        indent: 2,
        commaDangle: 'never',
        braceStyle: '1tbs',
        arrowParens: false
      }
    }
  },
  icon: {
    // SPA without server: bundle used icons into the client instead of fetching them at runtime
    clientBundle: {
      scan: true
    }
  },
  i18n: {
    locales: [{ code: 'en', language: 'en-US' }, { code: 'pl', language: 'pl-PL' }],
    defaultLocale: 'pl',
    vueI18n: 'i18n.config.ts', // resolved from the i18n/ directory
    strategy: 'no_prefix',
    detectBrowserLanguage: {
      useCookie: true,
      cookieCrossOrigin: true,
      cookieKey: 'i18n_redirected',
      fallbackLocale: 'en',
      redirectOn: 'root' // recommended
    }
  },
  runtimeConfig: {
    public: {
      affiliateBps: 50,
      formkitKey: 'redacted', // overwritten in .env file
      checkAdd: 'redacted', // overwritten in .env file
      blockcypherApiKey: '', // overwritten in .env file
      blockcypherApiKeyDoge: '', // overwritten in .env file
      commitHash: 'local' // overwritten in .env file
    }
  }

});