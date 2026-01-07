// https://nuxt.com/docs/api/configuration/nuxt-config
import { nodePolyfills } from 'vite-plugin-node-polyfills';
export default defineNuxtConfig({
  ssr: false,
  app: {
    head: {
      title: 'Krypto Wiedza',
      meta: [
        { property: 'og:title', content: 'Krypto Wiedza' },
        { name: 'description', content: 'Twój klucz, twoje krypto' },
        { property: 'og:description', content: 'Twój klucz, twoje krypto' },
        { property: 'og:image', content: '/171923842_padded_logo.png' },
        { property: 'og:url', content: 'https://kryptowiedza.com' },
        { property: 'og:type', content: 'website' },
        { name: 'twitter:title', content: 'Krypto Wiedza' },
        { name: 'twitter:description', content: 'Twój klucz, twoje krypto' },
        { name: 'twitter:image', content: '/171923842_padded_logo.png' },
        { name: 'twitter:card', content: 'summary' }
      ],
      script: [{ innerHTML: 'var exports = {};' }] // it makes possible to use crypto-browserify polyfill
    }
  },
  nitro: {
    preset: 'static'
  },
  devtools: { enabled: true },
  vite: {
    plugins: [
      nodePolyfills({
        globals: {
          Buffer: true, // can also be 'build', 'dev', or false
          global: true,
          process: true
        },
        exclude: ['buffer']
      })
    ]
  },
  extends: ['@nuxt/ui-pro'],
  modules: [
    '@pinia/nuxt',
    '@pinia-plugin-persistedstate/nuxt',
    '@nuxt/ui',
    '@nuxtjs/eslint-module',
    '@nuxtjs/i18n'
  ],
  eslint: {
    lintOnStart: false
  },
  i18n: {
    locales: ['en', 'pl'],
    defaultLocale: 'pl',
    vueI18n: './i18n.config.ts', // if you are using custom path, default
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