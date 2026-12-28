# Agentic Development Guidelines

This document provides instructions for AI agents and developers working on the Barba Wallet repository. It is a Nuxt 4 project (legacy root directory structure, no `app/` dir) using TypeScript, Nuxt UI 4, Tailwind CSS 4, and Pinia.

## 1. Build, Lint, and Test

### Commands
- **Node:** `>= 24.15` (required by Nuxt 4.7).
- **Install Dependencies:** `npm install` (if the native `node-hid` build fails because libusb headers are missing, use `npm install --ignore-scripts && npx nuxt prepare`; it is not needed by the browser app)
- **Development Server:** `npm run dev` (this runs app on http://localhost:7777/)
- **Build for Production:** `npm run build`
- **Deploy (Wrangler):** `npm run buildanddeploy`
- **Run Tests:** `npm test`
- **Lint Code:** `npm run lint` (Uses ESLint with auto-fix; flat config in `eslint.config.mjs`, generated base from `@nuxt/eslint`)
- **Type Check:** `npx nuxt typecheck`
- **Generate Static:** `npm run generate`

### Testing
- **Run Tests:** `npm test` (Vitest with the `nuxt` environment from `@nuxt/test-utils`, config in `vitest.config.ts`; `npm run test:watch` for watch mode).
- **Location:** `tests/**/*.spec.ts` (stores, swap quote, components). Import stores/components explicitly with `~/` aliases.
- **Network:** Tests never call real endpoints. `tests/helpers/replayNetwork.ts` replays recorded traffic (`tests/fixtures/swap-trade-assets.capture.json` by default, `secured-assets.capture.json` with the `capture` option) on the http level with MSW; unrecorded requests fail the test. Use `network.override(urlPart, body, status)` for error and edge cases.
- **Recording:** `npm run test:record -- <thor address> [FROM,TO,AMOUNT]` re-records the fixture from the running dev server with headless Brave (watch-only, stops at the swap estimate, nothing is signed or broadcast). `npm run test:record:secured` re-records the secured assets fixture from public endpoints, without the app. `npm run test:record:memoless` does the same for memoless swaps (nothing is registered) and `npm run test:record:transactions` for the list of transactions with their USD prices, `npm run test:record:status` for the THORChain status (paused chains).
- **Nuxt context:** Do not call composables like `useRuntimeConfig()` or `useXStore()` at module top level in stores; call them inside state/actions so modules can be imported in tests.

## 2. Code Style & Conventions

### General
- **Framework:** Nuxt 4 (Vue 3).
- **Language:** TypeScript (`lang="ts"`).
- **Style:** 2 spaces indentation, semicolons, single quotes.
- **Linting:** Strict ESLint rules. `console.log` is disallowed in production code; use `// eslint-disable-next-line no-console` if necessary for debugging but remove before commit.

### Vue Components (`.vue`)
- **Syntax:** Use `<script setup lang="ts">`.
- **API:** Use Vue Composition API (`ref`, `computed`, `watch`).
- **Imports:** Leverage Nuxt auto-imports (e.g., `ref`, `computed`, `useRouter`, `useI18n`) instead of manually importing them from `vue` or `nuxt`.
- **UI Library:** Use `@nuxt/ui` components (e.g., `<UButton>`, `<UInput>`, `<UContainer>`) and Tailwind CSS utility classes.
- **Naming:** PascalCase for component filenames and usage (e.g., `<AppHeader />`).
- **Structure:**
  ```vue
  <script setup lang="ts">
  // Logic
  </script>

  <template>
    <!-- Template -->
  </template>

  <style scoped>
  /* Scoped styles */
  </style>
  ```

### State Management (Pinia)
- **Definition:** Use `defineStore` with the Options Object syntax (`state`, `actions`, `getters`) as seen in `stores/wallet.ts`.
- **Usage:**
  ```typescript
  const walletStore = useWalletStore();
  const { someState } = storeToRefs(walletStore); // Preserve reactivity
  walletStore.someAction();
  ```
- **Persistence:** State persistence is configured via `pinia-plugin-persistedstate/nuxt` (`persist: { pick, storage: piniaPluginPersistedstate.localStorage() }`).

### TypeScript & Types
- **Strictness:** `strictNullChecks` is currently `false` in `tsconfig.json`, but aim for type safety where possible.
- **Imports:** Use aliased imports `~/` for internal files (e.g., `~/types`, `~/util`).
- **External Libs:** Explicitly import from `@xchainjs/*` and other node modules.
- **Type Definitions:** Store shared types in `types.d.ts` or specific files under `types/`.

### Error Handling
- Use `try/catch` blocks for async operations, especially network requests and wallet interactions.
- Update UI loading states (`isLoading...`) before and after async operations (in `finally` block).

### Internationalization (i18n)
- Use `useI18n()` composable.
- Access translations via `$t('key')` in templates.
- Default locale is `pl` (Polish), fallback `en`.

### Directory Structure
- `components/`: Vue components.
- `pages/`: Application routes.
- `stores/`: Pinia state stores.
- `util/`: Utility functions (crypto helpers, formatting).
- `server/`: Server-side logic (Nitro).
- `public/`: Static assets.

## 3. Configuration & Environment

### Runtime Config
- Public keys are exposed via `runtimeConfig.public` in `nuxt.config.ts`.
- Values are often overwritten by environment variables (e.g., `NUXT_PUBLIC_AFFILIATE_BPS`).
- **Production Build:** Uses `production.env` (`npm run build --dotenv production.env`).

### Dependencies & Libraries
- **Crypto:** Heavy reliance on `@xchainjs/*` packages for wallet operations (Bitcoin, Ethereum, Thorchain, etc.).
- **UI:** `@nuxt/ui` implies usage of Tailwind CSS classes and specific component props (e.g., `color="neutral"`, `variant="ghost"`). This is Nuxt UI v4: semantic colors (`primary`, `neutral`, `error`, `warning`, `info`, `success`), `UFormField`, `USeparator`, `USwitch`, `v-model:open` on modals/slideovers.
- **Icons:** Uses generic icon classes (e.g., `icon="i-heroicons-cog-16-solid"`).

## 4. Workflow for Agents
1.  **Analyze:** Read related files first. Check `package.json` for dependencies before importing new packages.
2.  **Lint & Test:** Always run `npm run lint` and `npm test` after modifying files to ensure formatting compliance. This project uses `eslint --fix`, so running it can save manual formatting effort.
3.  **Convention:** Match existing patterns.
    - If you see `@ts-ignore`, try to fix the type issue first. Use it only if strictly necessary to match existing style or deal with library inconsistencies.
    - Prefer `const` over `let`.
    - Use async/await for Promises.
4.  **UI Changes:**
    - When adding UI, use `@nuxt/ui` components to maintain consistency.
    - Check `app.config.ts` (theme colors) or `assets/css/main.css` (Tailwind 4 / Nuxt UI CSS entry) if styling looks off.
5.  **Refactoring:**
    - If modifying a Store, ensure you update the `state` type definition if adding new fields.
    - If modifying `nuxt.config.ts`, restart the dev server to apply changes.

If you need latest docs for any package use `context7`.
If you need to debug running website on local use `chrome-devtools`