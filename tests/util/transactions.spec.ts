import { describe, expect, it } from 'vitest';
import { assetFromStringEx, assetToString } from '@xchainjs/xchain-util';
import type { TransactionCoin } from '~/types';
import { type MidgardAction, parseAction, parseAssetName } from '~/util/transactions';

// Actions have the same shape as real ones, addresses and hashes are made up.
const WALLET = 'thor1wallet';
const OTHER = 'thor1other';
const ZERO_HASH = '0'.repeat(64);
const USDC = 'USDC-0XA0B86991C6218B36C1D19D4A2E9EB0CE3606EB48';

type Transfer = MidgardAction['in'][number];
function transfer(address: string, coins: Record<string, string>, txID = 'HASH', rest: Partial<Transfer> = {}): Transfer {
  return { address, coins: Object.entries(coins).map(([asset, amount]) => ({ asset, amount })), txID, ...rest };
}
function parse(action: Partial<MidgardAction>) {
  return parseAction({ type: 'send', status: 'success', date: '1797955868829447584', height: '29209504', in: [], out: [], metadata: {}, ...action }, [WALLET]);
}
const names = (coins: TransactionCoin[]) => coins.map(({ asset, amount }) => `${amount} ${assetToString(asset)}`);

describe('parseAssetName', () => {
  it.each([
    ['ETH.USDC.0XA0B86991C6218B36C1D19D4A2E9EB0CE3606EB48', `ETH.${USDC}`], // deposits to secured assets
    [`ETH-${USDC}`, `ETH-${USDC}`],
    ['BTC~BTC', 'BTC~BTC'],
    ['TCY', 'THOR.TCY'],
    ['rune', 'THOR.RUNE'],
    ['X/RUJI', 'THOR.RUJI'],
    ['x/ghost-vault/rune', 'THOR.GHOST-VAULT/RUNE']
  ])('reads %s as %s', (name, expected) => {
    expect(assetToString(parseAssetName(name))).toBe(expected);
  });
});

describe('parseAction', () => {
  describe('transfers', () => {
    const send = {
      in: [transfer(WALLET, { 'THOR.RUNE': '300000000' })],
      out: [transfer(OTHER, { 'THOR.RUNE': '300000000' })],
      metadata: { send: { memo: '', reason: '', networkFees: [{ asset: 'THOR.RUNE', amount: '20000000' }] } }
    };

    it('recognizes sent coins', () => {
      const transaction = parse(send);

      expect(transaction).toMatchObject({ type: 'sent', status: 'success', from: WALLET, to: OTHER, hash: 'HASH', height: '29209504', date: 1797955868829, received: [] });
      expect(names(transaction.spent)).toEqual(['300000000 THOR.RUNE']);
      expect(transaction.memo).toBeUndefined();
      expect(transaction.outboundHash).toBeUndefined();
    });

    it('recognizes received coins', () => {
      const transaction = parse({ ...send, in: [transfer(OTHER, { 'THOR.RUNE': '300000000' })], out: [transfer(WALLET, { 'THOR.RUNE': '300000000' })] });

      expect(transaction).toMatchObject({ type: 'received', from: OTHER, to: WALLET, spent: [] });
      expect(names(transaction.received)).toEqual(['300000000 THOR.RUNE']);
    });

    it('does not repeat the wrong network fee given by Midgard', () => {
      expect(parse(send).networkFees).toEqual([]);
    });

    it('gives the reason of a failure', () => {
      const transaction = parse({ ...send, status: 'failed', metadata: { send: { reason: 'insufficient funds' } } });

      expect(transaction).toMatchObject({ status: 'failed', reason: 'insufficient funds' });
    });
  });

  it.each([
    ['trade', 'ETH.ETH', 'ETH~ETH', 'tradeDeposit'],
    ['trade', 'ETH~ETH', 'ETH.ETH', 'tradeWithdraw'],
    ['secure', 'BTC.BTC', 'BTC-BTC', 'securedDeposit'],
    ['secure', 'BTC-BTC', 'BTC.BTC', 'securedWithdraw']
  ])('recognizes direction of %s: %s to %s', (type, spentAsset, receivedAsset, expected) => {
    const transaction = parse({ type, in: [transfer('from', { [spentAsset]: '5' })], out: [transfer('to', { [receivedAsset]: '4' }, 'PAYOUT')] });

    expect(transaction).toMatchObject({ type: expected, hash: 'HASH', outboundHash: 'PAYOUT' });
    expect(names(transaction.spent)).toEqual([`5 ${spentAsset}`]);
    expect(names(transaction.received)).toEqual([`4 ${receivedAsset}`]);
  });

  describe('swaps', () => {
    const swap = {
      type: 'swap',
      in: [transfer(WALLET, { 'ETH~ETH': '198304283' })],
      metadata: { swap: { memo: `=:BTC~BTC:${WALLET}:6504371/0/1`, txType: 'swap', liquidityFee: '1327804197', swapSlip: '20', affiliateFee: '50', networkFees: [{ asset: 'BTC.BTC', amount: '1000' }] } }
    };

    it('counts a payout on THORChain once, although it is listed twice', () => {
      const transaction = parse({ ...swap, out: [transfer(WALLET, { 'BTC~BTC': '6505671' }, ''), transfer(WALLET, { 'BTC~BTC': '6505671' })] });

      expect(names(transaction.received)).toEqual(['6505671 BTC~BTC']);
      expect(transaction).toMatchObject({ type: 'swap', status: 'success', liquidityFee: '1327804197', slip: 0.2, affiliateFee: 0.5 });
      expect(names(transaction.networkFees)).toEqual(['1000 BTC.BTC']);
      expect(transaction.targetAsset).toBeUndefined();
    });

    it('does not show the affiliate fee as received coins', () => {
      const transaction = parse({ ...swap, out: [transfer(OTHER, { 'THOR.RUNE': '31288300' }, '', { affiliate: true }), transfer('bc1q', { 'BTC.BTC': '6505671' }, 'PAYOUT')] });

      expect(names(transaction.received)).toEqual(['6505671 BTC.BTC']);
      expect(transaction).toMatchObject({ to: 'bc1q', outboundHash: 'PAYOUT' });
    });

    it('takes the bought asset from the memo until the payout', () => {
      const pending = parse({ ...swap, status: 'pending' });
      expect(pending.status).toBe('pending');
      expect(assetToString(pending.targetAsset)).toBe('BTC~BTC');

      expect(parse({ ...swap, status: 'pending', metadata: { swap: { memo: '=:b:bc1q' } } }).targetAsset).toBeUndefined();
    });

    it('shows the requested amount of a limit order', () => {
      const transaction = parse({ type: 'limit_swap', in: swap.in, out: [transfer(WALLET, { 'BTC~BTC': '750010' }), transfer(WALLET, { 'BTC~BTC': '750087' })], metadata: { limitSwap: { memo: '=<:BTC~BTC' } } });

      expect(transaction.type).toBe('limitSwap');
      expect(names(transaction.received)).toEqual(['750010 BTC~BTC']);
    });
  });

  describe('refunds', () => {
    const refund = { type: 'refund', status: 'pending' as const, metadata: { refund: { txType: 'swap', reason: 'emit asset 1 less than price limit 2', memo: '=:ETH~ETH:thor1wallet' } } };

    it.each(['BCH~BCH', 'BTC-BTC', 'THOR.RUNE'])('of %s are finished, although Midgard leaves them pending', (asset) => {
      const transaction = parse({ ...refund, in: [transfer(WALLET, { [asset]: '516808613' })] });

      expect(transaction).toMatchObject({ type: 'swap', status: 'refunded', received: [], reason: 'emit asset 1 less than price limit 2' });
      expect(names(transaction.spent)).toEqual([`516808613 ${asset}`]);
      expect(transaction.targetAsset).toBeUndefined();
    });

    it('of L1 assets are pending until the payout', () => {
      const inputs = [transfer('0xabc', { 'ETH.ETH': '310379780' })];

      expect(parse({ ...refund, in: inputs }).status).toBe('pending');
      expect(parse({ ...refund, status: 'success', in: inputs, out: [transfer('0xabc', { 'ETH.ETH': '310362776' }, 'PAYOUT')] })).toMatchObject({ status: 'refunded', received: [], outboundHash: 'PAYOUT' });
    });

    it('are failed when the amount does not cover the fee of the payout, because Midgard leaves them pending forever', () => {
      const metadata = { refund: { txType: 'swap', reason: 'trading halted; fail to refund (1498 BTC.BTC): not enough asset to pay for fees' } };

      expect(parse({ ...refund, metadata, in: [transfer('bc1q', { 'BTC.BTC': '1498' })] }).status).toBe('failed');
    });

    it('of a part of a swap do not repeat the payout of the other part', () => {
      const out = [transfer(WALLET, { 'ETH~ETH': '991' }, ''), transfer(WALLET, { 'ETH~ETH': '991' })];
      const transaction = parse({ ...refund, in: [transfer(WALLET, { 'BTC~BTC': '2175228' })], out });

      expect(transaction).toMatchObject({ status: 'refunded', received: [] });
      expect(names(transaction.spent)).toEqual(['2175228 BTC~BTC']);
    });

    it('are named after the refunded operation', () => {
      const inputs = [transfer(WALLET, { 'THOR.RUNE': '1' })];

      expect(parse({ ...refund, in: inputs, metadata: { refund: { txType: 'unknown', memo: '=<:BTC~BTC' } } }).type).toBe('limitSwap');
      expect(parse({ ...refund, in: inputs, metadata: { refund: { txType: 'add', memo: '+:BTC.BTC' } } }).type).toBe('refund');
    });
  });

  describe('other transactions', () => {
    it('shows coins sent to a contract', () => {
      const transaction = parse({ type: 'contract', in: [transfer(WALLET, {})], out: [transfer(OTHER, {})], metadata: { contract: { contractType: 'wasm-rujira-staking/liquid.bond', funds: `17131636268tcy,5eth-${USDC.toLowerCase()}` } } });

      expect(transaction).toMatchObject({ type: 'contract', contract: 'wasm-rujira-staking/liquid.bond', received: [] });
      expect(names(transaction.spent)).toEqual(['17131636268 THOR.TCY', `5 ETH-${USDC}`]);
    });

    it('shows only the withdrawn liquidity, without the dust amount which started it', () => {
      const transaction = parse({ type: 'withdraw', in: [transfer(WALLET, { 'THOR.RUNE': '1' })], out: [transfer(WALLET, { 'THOR.RUNE': '40875411872' }, ''), transfer('0xabc', { 'ETH.ETH': '7' }, 'PAYOUT')] });

      expect(transaction).toMatchObject({ type: 'withdrawLiquidity', spent: [], outboundHash: 'PAYOUT' });
      expect(names(transaction.received)).toEqual(['40875411872 THOR.RUNE', '7 ETH.ETH']);
    });

    it('marks a failed transaction, although Midgard gives it a success status', () => {
      expect(parse({ type: 'failed', in: [transfer(WALLET, { 'THOR.RUNE': '5' })], metadata: { failed: { reason: 'deposits are paused' } } })).toMatchObject({ type: 'failed', status: 'failed', reason: 'deposits are paused' });
    });

    it('ignores empty hashes and accepts missing sides and unknown types', () => {
      expect(parse({ type: 'addLiquidity', in: [transfer(WALLET, { 'THOR.RUNE': '4683753' }, ZERO_HASH)] })).toMatchObject({ type: 'addLiquidity', hash: undefined, to: undefined });
      expect(parse({ type: 'runePoolWithdraw', out: [transfer(WALLET, { 'THOR.RUNE': '9905006' })] })).toMatchObject({ type: 'runePoolWithdraw', from: undefined, hash: 'HASH' });
      expect(parse({ type: 'something_new', metadata: undefined })).toMatchObject({ type: 'other', spent: [], received: [] });
    });

    it('keeps assets with their type', () => {
      expect(parse({ type: 'tcy_stake', in: [transfer(WALLET, { 'THOR.TCY': '1' })] }).spent[0].asset).toEqual(assetFromStringEx('THOR.TCY'));
    });
  });
});
