# Barba Wallet

Please create .env file with proper variables:

```dotenv
NUXT_PUBLIC_FORMKIT_KEY=string
NUXT_UI_PRO_LICENSE=string
PORT=number
NUXT_PUBLIC_AFFILIATE_BPS=number
NUXT_PUBLIC_CHECK_ADD=webhook_url

NUXT_PUBLIC_BLOCKCYPHER_API_KEY=key
NUXT_PUBLIC_BLOCKCYPHER_API_KEY_DOGE=key
```

Make sure to install the dependencies:

```bash
npm install
```

## Development Server

Start the development server on `http://localhost:7777`:

```bash
# npm
npm run dev

# pnpm
pnpm run dev

# yarn
yarn dev

# bun
bun run dev
```

## Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm run build

# yarn
yarn build

# bun
bun run build
```

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm run preview

# yarn
yarn preview

# bun
bun run preview
```

## Tests

Unit tests run with Vitest inside a Nuxt runtime (`@nuxt/test-utils`):

```bash
npm test
```

Tests do not touch the network. They replay recorded THORChain traffic (`tests/fixtures/*.capture.json`)
through `tests/helpers/replayNetwork.ts`; a request which is missing in the recording fails the test.

To record the traffic of `swap-trade-assets.capture.json` again (requests, responses and timing of balances, pools and swap quote for
trade assets), start the dev server and run the recorder. It drives a headless
Brave with a temporary profile through the DevTools protocol, opens the wallet watch-only for the given
public address and stops at the swap estimate, so nothing is signed or broadcast:

```bash
npm run test:record -- <thor address with trade asset balances> BTC.BTC,LTC.LTC,0.01
```

Use `BROWSER_BIN` to record with another Chromium based browser.

Responses for secured assets (`secured-assets.capture.json`) come only from public endpoints, so they are
recorded without the app:

```bash
npm run test:record:secured
```

The same applies to the list of transactions (`transactions.capture.json`):

```bash
npm run test:record:transactions
```

and to the THORChain status (`thorchain-status.capture.json`). Record it when some chains are paused, because the tests check them:

```bash
npm run test:record:status
```
