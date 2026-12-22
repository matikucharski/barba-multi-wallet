# Memoless swaps: how they work and how we add them

Status: phase 1 is implemented. It has not been tried with real coins yet, see [Tests](#tests). Network facts were checked on mainnet on 2026-12-22.

## 1. The idea

A normal THORChain swap is a payment with a note (memo) attached: "swap this to ETH and send it to 0x…".
Most wallets and chains make it hard to attach that note.

In a memoless swap the note is stored on THORChain first. THORChain gives it a 5-digit number, and the user puts that number in the last digits of the amount.

```mermaid
sequenceDiagram
  participant B as Barba Wallet
  participant T as THORChain
  participant W as Any AVAX wallet
  B->>T: 1. Store note "AVAX to ETH, pay 0x…" (about 0.04 RUNE)
  T-->>B: 2. Your number is 20002
  B->>W: 3. Show: send exactly 10.00020002 AVAX to this address
  W->>T: 4. Plain transfer, no memo
  T->>T: 5. Reads 20002 from the amount and finds the note
  T-->>W: 6. ETH arrives at 0x…
```

Barba needs only a THORChain account with a little RUNE. It never touches AVAX or ETH.

## 2. Network rules

| Rule | Value now | Consequence |
| --- | --- | --- |
| Registration cost | 0.02 RUNE + 0.02 RUNE network fee, rises when many numbers are in use | User needs some RUNE. It is spent even if they never send the deposit |
| Lifetime | 3600 blocks, about 6 hours | Checked when THORChain **finalises** the deposit, not when it is sent |
| Uses | 1 per number | One registration = one deposit |
| Number | last 5 digits, at 8 decimals (6 for XRP, TRX, ATOM) | Amount moves in steps of 0.001 coin (0.1 for XRP, TRX, ATOM). For BTC that step is about $45 |
| Assignment | numbers are handed out in sequence | A typo can hit somebody else's active number |
| Kill switch | `HALTMEMOLESS` = 0 (on) | Check before registering and before showing the deposit |

## 3. Which assets

**Source (what the user sends)**

| Asset | Phase 1 | Why |
| --- | --- | --- |
| BTC, ETH, LTC, BCH, DOGE, AVAX, BNB, ETH on Base, SOL, XRP, TRX, ZEC | Yes | Completed memoless swaps with a payout found on-chain for each of them. For SOL only older ones were found, so its status tracking is not confirmed with a recent swap |
| ATOM | Hidden while halted | Worked before, but its chain is halted on THORChain now |
| USDC, USDT and other tokens on ETH, AVAX, BSC, Base | **No** | A plain token transfer to the vault is only noticed when the `EVMDirectERC20Inbound-<chain>` switch is on, and it is not set for any chain. The deposit would be ignored and not refunded |
| USDT on Tron | Later | 5 payouts and 1 refund found on-chain, but how the deposits were sent has to be checked first |
| XMR | No | Chain is halted |

**Destination (what the user receives):** any asset with an active pool, tokens included, because THORChain makes that payment itself.

## 4. Storage: no database

THORChain keeps the note, the number and the id of the deposit that used it. We save only what is needed to find it again, in a persisted Pinia store like the existing ones:

`registrationHash`, `fromAsset`, `toAsset`, `amount`, `destinationAddress`, `refundAddress`, `reference`, `expiresAtHeight`, `depositTxId`, `status`

- None of this is secret, but it links addresses together, so `forgetWallet()` has to clear it.
- Lost before the deposit: register again for about 0.04 RUNE.
- Lost after the deposit: the swap still finishes. It can be tracked by the deposit transaction id.
- Midgard did not list the registration we looked up, so the list can not be rebuilt from there on another device.

A backend would be needed only to pay the registration for users without RUNE, to sync devices or to send notifications.

## 5. User flow

1. **Form:** source asset, amount, destination asset, destination address, refund address on the source chain.
   The destination is prefilled when the wallet supports that chain, otherwise it is pasted.
2. **Quote:** output, fees, registration cost, and a warning that the final amount will be slightly higher than typed.
3. **Confirm** with the keystore password. This sends the registration.
4. **Deposit screen:** exact amount and address, each with its own copy button, QR code, time limit. The QR code contains only the address by default. It can also contain the amount, or be a MetaMask link. On a phone there is an "Open in MetaMask" button.
5. **Status:** waiting for deposit, swapping, done or refunded. It survives a page reload.

## 6. Implementation

### New files

- `util/memolessAssets.ts`: allowed source assets, their reference precision and safety margins.
- `util/memolessSwap.ts`:
  - `quoteMemolessSwap()` calls THORNode `/quote/swap` directly with `refund_address` and `liquidity_tolerance_bps`. THORNode validates both addresses, also for chains we do not integrate. The limit is counted from the expected output, while the older `tolerance_bps` counts it from a price without fees.
  - BTC, LTC, BCH, DOGE and ZEC refuse a quote with both addresses, because their own memos are short. The limit of the source chain does not apply to a stored note, so the app asks for a quote without the refund address and adds it to the note itself. The refund address is still validated by the first, refused request.
  - `registerMemolessSwap()` sends a `MsgDeposit` of 0 RUNE with memo `REFERENCE:<asset>:<memo from the quote>`.
  - `encodeReference()` works on integers only, never on floats.
  - `getMemolessDeposit()` is the safety gate described below.
  - `getMemolessSwapUpdate()` reads `/memo/{registrationHash}`, then `/tx/status/{depositTxId}`.
- `stores/memoless.ts`: persisted list of swaps.
- `composables/useMemolessError.ts`: translated error messages.
- `components/MemolessSwapForm.vue`, `components/MemolessDeposit.vue` (checks everything again every 10 seconds), `components/MemolessStatusBadge.vue`, `pages/memoless.vue`.
- `components/AddressInput.vue` and `util/qrCode.ts`: address field with a QR scanner. Payment links (`bitcoin:…?amount=`, `ethereum:…@1`) are reduced to the address. For a token transfer link it is the recipient, never the token contract, and text which is not understood stays unchanged, so the address check refuses it.
- `util/paymentLinks.ts`: links with the address and the amount for the QR code of the deposit.
  - BTC, LTC, BCH, DOGE, ZEC, SOL and ETH use the common formats (BIP21 and similar, `ethereum:…@1?value=`). The BTC and ETH codes were tested on a phone with Cake Wallet, the other coins were not.
  - AVAX, Base and BNB have no common link, because Cake Wallet ignores the network in it and would prepare a transfer of ETH.
  - MetaMask reads only the address from `ethereum:` links, so it gets its own `https://link.metamask.io/send/…` link. Tested on a phone with ETH and AVAX. It is not offered from 1000 coins up, because MetaMask can not read such a number. On a computer this link leads to the download page, and the browser extension does not support it, so the button is visible only on touch screens.
  - XRP and TRX have only the address: there is no link common to most wallets.
- `components/MemolessInfoButton.vue`, `components/modals/MemolessInfo.vue`: "How does it work?" explanation, available on the form and on the deposit screen.

### Changed files

- `layouts/dashboard.vue`: menu entry. `pages/swap.vue`: link for users whose coins are in another wallet.
- `stores/wallet.ts`: `forgetWallet()` also resets the new store.
- `i18n/i18n.config.ts` (pl and en), `types.d.ts`.

`SwapForm.vue` stays as it is. It is built around wallet balances and signing, and this flow has neither.

### Safety rules

1. Show the deposit only if `/memo/check/{asset}/{amount}` returns **our exact memo**, `usage_count` 0 and `available: false`.
   `available: true` means that nobody registered this number, so a deposit would not be swapped.
2. Round the typed amount **down** to the step, quote that amount, then add the number. The deposit is then never lower than the quoted amount, so the price limit does not cause a refund because of rounding.
3. Always set a price limit. The user can send hours after the quote.
4. Load the vault address again each time the deposit screen opens, and hide it if the chain or memoless swaps are halted, or if THORChain has paused sending coins out (`HALTSIGNING`, `HALTSIGNING<chain>`) on one of the two chains. In that case the swap would be made, but its payout or refund would wait.
5. Hide the deposit details well before expiry: 2 hours for BTC, LTC, BCH, DOGE and ZEC, 30 minutes for the rest.
6. Require the refund address, and explain its limit: it works only when the number was recognised. Otherwise the refund goes to the sender.
7. Block amounts below the quote's `recommended_min_amount_in` and the chain's dust threshold.

### Warnings shown to the user

- Send the exact amount. Changing the last digits can send the money to a stranger.
- Do not send from an exchange. Its fee can change the amount, and a refund would go to the exchange.
- Do not send from a smart contract wallet (e.g. Safe). THORChain does not see such transfers of native coins.
- Send once. A second deposit with the same number is not swapped.
- If THORChain received a different amount than expected, the app says so: somebody else (even with a tiny transfer) can use up a number.

### Tests

- Unit: amount encoding for 8, 9, 18 and 6 decimals, rounding, reference with leading zeros, every rejection in `getMemolessDeposit()`.
- Store: persistence, resume after reload, expiry, reset on forget wallet.
- Component: the deposit is hidden when the check fails, warnings are visible.
- Fixture: a recording of public read-only endpoints (`npm run test:record:memoless`), replayed with `replayNetwork.ts`.
- Dry run, done by hand on 2026-12-22: a registration signed by the app was accepted by `/cosmos/tx/v1beta1/simulate` on mainnet, with the signer replaced by a funded account. It was refused without funds and with a broken note. Nothing was broadcast.
- **Still to do:** one real swap with a small amount, done by the wallet owner.

## 7. Phases

1. **Native coins, registration paid by the user.** Everything above.
2. **Receive into Barba.** AVAX to secured ETH on the user's own THORChain address. A quote for this pair works today. Possibly also a deposit of AVAX as a secured asset without a swap (needs a separate check).
3. **Optional.** Free registration for users without RUNE, tokens once THORChain enables plain token transfers.

About free registration: the official service at `api.thorchain.org/memoless` needs no API key, but it did not return a CORS header for an unknown origin, so our static app would probably need a proxy. It would also make us depend on a third party.

## 8. Decisions made for phase 1

1. Users pay the registration in RUNE: no backend, and nobody in the middle.
2. Default price limit: 3 %, editable.
3. No affiliate fee. The current swap form shows one, but its quote request does not contain an affiliate, so it seems that nothing is charged today. Left out here until that is settled.

## Sources

- [Memoless swaps guide](https://dev.thorchain.org/swap-guide/memoless-swaps.html)
- [Reference memo documentation](https://dev.thorchain.org/concepts/memos.html)
- [THORNode source](https://gitlab.com/thorchain/thornode), `handler_reference_memo.go`, `handler_observed_tx_helpers.go` and the EVM block scanner. The matching and numbering rules are the same in the `mainnet` branch and v3.22.0. The network runs 3.22.3, for which no public tag was found.
- [Token support issue](https://gitlab.com/thorchain/thornode/-/work_items/2839) and [direct token transfers](https://gitlab.com/thorchain/thornode/-/merge_requests/4750)
- [Official swap interface](https://github.com/thorchain/swap.thorchain)
- Example: AVAX to SOL, deposit of 1.60000055 AVAX with number 00055, transaction `587AF4A2FF0BA071B577E2D446D2E719397540958D69990A210828CDB20041A4`
