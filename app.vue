<template>
  <UApp>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>

<script setup lang="ts">
import axios from 'axios';
import { register9Rheader } from '@xchainjs/xchain-util';

// adds x-client-id header to requests sent to Liquify endpoints by xchainjs libs (they share this axios instance)
register9Rheader(axios);

// transactions used to be kept there, now they are always fetched
localStorage.removeItem('wallet-transactions');

const config = useRuntimeConfig();
// add this to make blockcypher api work
process.env.BLOCKCYPHER_API_KEY = config.public.blockcypherApiKey;
const appConfig = useAppConfig();
/*
useSeoMeta({
  title: appConfig.title,
  description: 'Twój klucz, twoje krypto',
  ogTitle: 'Barba Wallet',
  ogDescription: 'Your key, your crypto',
  ogImage: '/171923842_padded_logo.png',
  twitterTitle: 'Barba Wallet',
  twitterDescription: 'Twój klucz, twoje krypto',
  twitterImage: '/171923842_padded_logo.png',
  twitterCard: 'summary'
});
*/

useHead({
  title: appConfig.title,
  meta: [
    { name: 'viewport', content: 'width=device-width, initial-scale=1' }
  ],
  htmlAttrs: {
    lang: 'en'
  },
  link: [
    {
      rel: 'icon',
      type: 'image/x-icon',
      href: '/favicon.ico?=1'
    },
    {
      rel: 'apple-touch-icon',
      type: 'image/png',
      href: '/apple-touch-icon.png'
    },
    {
      rel: 'icon',
      type: 'image/png',
      sizes: '32x32',
      href: '/favicon-32x32.png'
    },
    {
      rel: 'icon',
      type: 'image/png',
      sizes: '16x16',
      href: '/favicon-16x16.png'
    },
    { rel: 'manifest', href: '/site.webmanifest' }
  ]
});

</script>
