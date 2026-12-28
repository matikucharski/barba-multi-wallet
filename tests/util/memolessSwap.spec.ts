import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type AnyAsset, assetFromStringEx, assetToString, AssetType } from '@xchainjs/xchain-util';
import {
  BTC_ADDRESS, createSwap, DEPOSIT_HASH, EVM_ADDRESS, height, inbounds, memolessCapture, mimir, notFound, quoteParams, recordedAt, recordedQuote,
  REFERENCE, referenceCheck, registeredCapture, registration, REGISTRATION_HASH, txStatus, vaultOf
} from '../helpers/memoless';
import { findEntry, replayNetwork } from '../helpers/replayNetwork';
import { getMemolessTargetAssets, memolessSourceAssets } from '~/util/memolessAssets';
import {
  encodeReference, formatAmount, formatDepositAmount, getMemolessDeposit, getMemolessSwapUpdate, isDifferentDeposit, parseAmount, quoteMemolessSwap,
  registerMemolessSwap, roundDownToStep
} from '~/util/memolessSwap';
import { thorClient } from '~/util/thorClient';
import { getWalletWithSeed } from '~/util/walletUtils';

const TEST_SEED = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const asset = (name: string) => assetFromStringEx(name) as AnyAsset;

describe('memoless swap amounts', () => {
  it('parses amounts without losing any digit', () => {
    expect(parseAmount('10.00020002')).toBe(1_000_020_002n);
    expect(parseAmount('0,5')).toBe(50_000_000n);
    expect(parseAmount('.5')).toBe(50_000_000n);
    expect(parseAmount('90071992.54740993')).toBe(9_007_199_254_740_993n); // does not fit in a float
    expect(parseAmount('0.123456789')).toBe(12_345_678n);
  });

  it.each(['', '.', 'abc', '1.2.3', '-1', '1e5'])('refuses "%s" as an amount', (text) => {
    expect(parseAmount(text)).toBeNull();
  });

  it('formats amounts', () => {
    expect(formatAmount(1_000_000_000n)).toBe('10');
    expect(formatAmount('1')).toBe('0.00000001');
    expect(formatAmount(1_000_000_000n, 8)).toBe('10.00000000');
  });

  it.each([
    ['BTC.BTC', 5_000_000n, '20002', 5_020_002n, '0.05020002'],
    // 9 and 18 decimals on the source chain, THORChain reads only the first 8
    ['SOL.SOL', 100_000_000n, '00055', 100_000_055n, '1.00000055'],
    ['AVAX.AVAX', 1_000_000_000n, '20010', 1_000_020_010n, '10.00020010'],
    // coins with 6 decimals
    ['XRP.XRP', 10_000_000_000n, '20002', 10_002_000_200n, '100.020002'],
    ['TRON.TRX', 5_000_000_000n, '00100', 5_000_010_000n, '50.000100']
  ])('puts the reference in the last digits of %s', (name, amount, reference, expected, text) => {
    const encoded = encodeReference(asset(name), amount, reference);

    expect(encoded).toBe(expected);
    expect(formatDepositAmount(asset(name), encoded)).toEqual({ text, start: text.slice(0, -5), reference });
  });

  it('replaces digits which take the place of the reference', () => {
    expect(roundDownToStep(asset('BTC.BTC'), 5_199_999n)).toBe(5_100_000n);
    expect(roundDownToStep(asset('XRP.XRP'), 5_199_999_999n)).toBe(5_190_000_000n);
    expect(encodeReference(asset('BTC.BTC'), 5_199_999n, '00001')).toBe(5_100_001n);
  });

  it.each(['', '123', '123456', '00000', 'abcde'])('refuses "%s" as a reference', (reference) => {
    expect(() => encodeReference(asset('BTC.BTC'), 5_000_000n, reference)).toThrow('notConfirmed');
  });
});

describe('memoless swap assets', () => {
  it('never offers tokens as a source, because plain token transfers are ignored by vaults', () => {
    expect(memolessSourceAssets).toHaveLength(12);
    expect(memolessSourceAssets.filter(({ type, symbol }) => type !== AssetType.NATIVE || symbol.includes('-'))).toEqual([]);
  });

  it('offers L1 assets as a target, tokens included', () => {
    const names = getMemolessTargetAssets(asset('AVAX.AVAX')).map(target => assetToString(target));

    expect(names).toEqual(expect.arrayContaining(['THOR.RUNE', 'ETH.ETH', 'ETH.USDC-0XA0B86991C6218B36C1D19D4A2E9EB0CE3606EB48']));
    expect(names).not.toContain('AVAX.AVAX');
  });
});

describe('memoless swap on THORChain', () => {
  let network: ReturnType<typeof replayNetwork>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: recordedAt });
    network = replayNetwork({ capture: registeredCapture });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    thorClient.purgeClient();
    network.restore();
  });

  describe('quote', () => {
    it('is made for the amount without the reference', async () => {
      const quote = await quoteMemolessSwap({ ...quoteParams, amount: 1_000_099_999n });

      expect(quote).toMatchObject({
        amount: 1_000_000_000n,
        maxAmount: 1_000_100_000n,
        expectedOutput: BigInt(recordedQuote.expected_amount_out),
        minOutput: BigInt(recordedQuote.memo.split(':')[3]),
        memo: recordedQuote.memo,
        registrationCost: BigInt(mimir.MEMOLESSTXNCOST) + 2_000_000n
      });
      expect(quote.minOutput).toBeLessThan(quote.expectedOutput);
    });

    it('contains the refund address also when it does not fit in the memo of the source chain', async () => {
      const quote = await quoteMemolessSwap({ ...quoteParams, fromAsset: asset('BTC.BTC'), amount: 1_000_000n, refundAddress: BTC_ADDRESS });

      const limit = findEntry('from_asset=BTC.BTC&to_asset=ETH.ETH&amount=1000000&destination=0x9858EfFD232B4033E47d90003D41EC34EcaEda94&liquidity_tolerance_bps=300', { ...memolessCapture, entries: memolessCapture.entries.filter(({ status }) => status === 200) }).body.memo.split(':')[3];
      expect(quote.memo).toBe(`=:e:${EVM_ADDRESS}/${BTC_ADDRESS}:${limit}`);
    });

    it.each([
      ['a destination of another chain', { destinationAddress: BTC_ADDRESS }, 'invalidDestination', 'ETH'],
      ['an unknown destination', { destinationAddress: '0x123' }, 'invalidDestination', 'ETH'],
      ['an empty destination', { destinationAddress: ' ' }, 'invalidDestination', 'ETH'],
      ['an empty refund address', { refundAddress: '' }, 'invalidRefund', 'AVAX'],
      ['a refund address of another chain', { fromAsset: asset('BTC.BTC'), amount: 1_000_000n }, 'invalidRefund', 'BTC'],
      // rounded up to the place taken by the reference
      ['an amount below the minimum', { amount: 100_000n }, 'amountTooLow', '0.142 AVAX'],
      ['an amount below the reference', { amount: 99_999n }, 'amountTooLow', '0.001 AVAX']
    ])('refuses %s', async (_name, params, code, details) => {
      await expect(quoteMemolessSwap({ ...quoteParams, ...params })).rejects.toMatchObject({ code, details });
    });

    it.each([
      ['another destination', `=:e:0x0000000000000000000000000000000000000001/${EVM_ADDRESS}:3699210`],
      ['no refund address', `=:e:${EVM_ADDRESS}:3699210`],
      ['no price limit', `=:e:${EVM_ADDRESS}/${EVM_ADDRESS}`],
      ['a zero price limit', `=:e:${EVM_ADDRESS}/${EVM_ADDRESS}:0/1/0`],
      ['another action', `+:e:${EVM_ADDRESS}/${EVM_ADDRESS}:3699210`]
    ])('refuses a memo with %s', async (_name, memo) => {
      network.override('from_asset=AVAX.AVAX', { ...recordedQuote, memo });

      await expect(quoteMemolessSwap(quoteParams)).rejects.toMatchObject({ code: 'unexpectedMemo' });
    });

    it('is not made when memoless swaps are halted', async () => {
      network.override('/thorchain/mimir', { ...mimir, HALTMEMOLESS: 1 });

      await expect(quoteMemolessSwap(quoteParams)).rejects.toMatchObject({ code: 'halted' });
      expect(network.callsTo('/quote/swap')).toEqual([]);
    });

    it.each(['AVAX', 'ETH'])('is not made when %s chain is paused', async (chain) => {
      network.override('/inbound_addresses', inbounds.map(inbound => inbound.chain === chain ? { ...inbound, chain_trading_paused: true } : inbound));

      await expect(quoteMemolessSwap(quoteParams)).rejects.toMatchObject({ code: 'chainHalted', details: chain });
    });

    it.each([
      ['the destination chain', 'HALTSIGNINGETH', 'ETH'],
      ['the source chain, which refunds are sent on', 'HALTSIGNINGAVAX', 'AVAX'],
      ['all chains', 'HALTSIGNING', 'AVAX'],
      ['the destination chain by the other switch', 'HALTOUTBOUNDETH', 'ETH'],
      ['all chains by the other switch', 'HALTOUTBOUND', 'AVAX']
    ])('is not made when payouts are paused on %s', async (_name, key, chain) => {
      network.override('/thorchain/mimir', { ...mimir, [key]: height - 100 });

      await expect(quoteMemolessSwap(quoteParams)).rejects.toMatchObject({ code: 'payoutsPaused', details: chain });
      expect(network.callsTo('/quote/swap')).toEqual([]);
    });

    it.each([
      ['new swaps are paused', { HALTNEWSWAPS: 1 }],
      ['THORChain does not accept its own transactions', { HALTTHORCHAIN: 1 }]
    ])('is not made when %s', async (_name, paused) => {
      network.override('/thorchain/mimir', { ...mimir, ...paused });

      await expect(quoteMemolessSwap(quoteParams)).rejects.toMatchObject({ code: 'halted' });
      expect(network.callsTo('/quote/swap')).toEqual([]);
    });

    it('is not made when only new swaps of the chain are paused', async () => {
      network.override('/inbound_addresses', inbounds.map(inbound => inbound.chain === 'ETH' ? { ...inbound, new_swaps_paused: true } : inbound));

      await expect(quoteMemolessSwap(quoteParams)).rejects.toMatchObject({ code: 'chainHalted', details: 'ETH' });
    });

    it.each([
      ['THOR.RUNE', 'HALTTHORTRADING'],
      ['THOR.TCY', 'HALTTCYTRADING']
    ])('is not made when swaps of %s are paused', async (toAsset, key) => {
      network.override('/thorchain/mimir', { ...mimir, [key]: 1 });

      await expect(quoteMemolessSwap({ ...quoteParams, toAsset: assetFromStringEx(toAsset), destinationAddress: memolessCapture.address }))
        .rejects.toMatchObject({ code: 'chainHalted', details: 'THOR' });
    });

    it('does not depend on payouts of other chains', async () => {
      network.override('/thorchain/mimir', { ...mimir, HALTSIGNINGBTC: 1 });

      await expect(quoteMemolessSwap(quoteParams)).resolves.toMatchObject({ amount: quoteParams.amount });
    });
  });

  describe('registration', () => {
    it('sends only the memo, without any coins', async () => {
      const deposit = vi.spyOn(thorClient, 'deposit').mockResolvedValue(REGISTRATION_HASH);
      const wallet = await getWalletWithSeed(TEST_SEED, ['THOR']);

      const hash = await registerMemolessSwap(wallet, await quoteMemolessSwap(quoteParams));

      expect(hash).toBe(REGISTRATION_HASH);
      expect(deposit).toHaveBeenCalledTimes(1);
      const [params] = deposit.mock.calls[0];
      expect(params.memo).toBe(`REFERENCE:AVAX.AVAX:${recordedQuote.memo}`);
      expect(params.amount.amount().toString()).toBe('0');
      expect(assetToString(params.asset)).toBe('THOR.RUNE');
    });

    it('is not sent for an expired quote or when the chain is paused', async () => {
      const deposit = vi.spyOn(thorClient, 'deposit').mockResolvedValue(REGISTRATION_HASH);
      const wallet = await getWalletWithSeed(TEST_SEED, ['THOR']);
      const quote = await quoteMemolessSwap(quoteParams);

      await expect(registerMemolessSwap(wallet, { ...quote, expiresAt: recordedAt })).rejects.toMatchObject({ code: 'quoteExpired' });
      network.override('/thorchain/mimir', { ...mimir, HALTMEMOLESS: 1 });
      await expect(registerMemolessSwap(wallet, quote)).rejects.toMatchObject({ code: 'halted' });
      network.override('/thorchain/mimir', { ...mimir, HALTSIGNINGETH: 1 });
      await expect(registerMemolessSwap(wallet, quote)).rejects.toMatchObject({ code: 'payoutsPaused' });
      expect(deposit).not.toHaveBeenCalled();
    });
  });

  describe('deposit', () => {
    it('is shown when THORChain confirms the same swap for the same amount', async () => {
      const deposit = await getMemolessDeposit(createSwap());

      expect(deposit).toEqual({
        address: vaultOf('AVAX'),
        amount: 1_000_020_002n,
        expiresAtHeight: height + 3590,
        deadline: recordedAt + (3590 * 6 - 30 * 60) * 1000
      });
    });

    it.each([
      ['nobody registered the reference', { available: true, memo: '', expires_at: '0' }],
      ['the reference belongs to another swap', { memo: recordedQuote.memo.replaceAll(EVM_ADDRESS, '0x0000000000000000000000000000000000000001') }],
      ['the amount means another reference', { reference: '20003' }],
      ['the reference was already used', { usage_count: '1' }]
    ])('is not shown when %s', async (_name, response) => {
      network.override('/memo/check/', { ...referenceCheck, ...response });

      await expect(getMemolessDeposit(createSwap())).rejects.toMatchObject({ code: 'notConfirmed' });
    });

    it('is not shown when the check fails', async () => {
      network.override('/memo/check/', { code: 3, message: 'memoless transactions are currently halted' }, 400);

      await expect(getMemolessDeposit(createSwap())).rejects.toMatchObject({ code: 'thornode', details: 'memoless transactions are currently halted' });
    });

    it('is not shown when the source chain is paused', async () => {
      network.override('/inbound_addresses', inbounds.map(inbound => ({ ...inbound, halted: inbound.chain === 'AVAX' })));

      await expect(getMemolessDeposit(createSwap())).rejects.toMatchObject({ code: 'chainHalted', details: 'AVAX' });
    });

    it('is not shown shortly before the reference expires', async () => {
      network.override('/memo/check/', { ...referenceCheck, expires_at: String(height + 300) }); // 30 minutes
      await expect(getMemolessDeposit(createSwap())).rejects.toMatchObject({ code: 'tooLate' });

      network.override('/memo/check/', { ...referenceCheck, expires_at: String(height + 301) });
      await expect(getMemolessDeposit(createSwap())).resolves.toMatchObject({ amount: 1_000_020_002n });
    });
  });

  describe('status', () => {
    it('waits for the registration', async () => {
      network.override(`/memo/${REGISTRATION_HASH}`, notFound, 400);
      const swap = createSwap({ status: 'registering', reference: undefined });

      expect(await getMemolessSwapUpdate(swap)).toEqual({});
      vi.setSystemTime(recordedAt + 11 * 60 * 1000);
      expect(await getMemolessSwapUpdate(swap)).toEqual({ status: 'failed' });
    });

    it('gets the reference', async () => {
      const update = await getMemolessSwapUpdate(createSwap({ status: 'registering', reference: undefined }));

      expect(update).toEqual({ reference: REFERENCE, status: 'waiting' });
    });

    it('expires', async () => {
      network.override(`/memo/${REGISTRATION_HASH}`, { ...registration, height: String(height - 3601) });

      expect(await getMemolessSwapUpdate(createSwap())).toMatchObject({ status: 'expired' });
    });

    it('expires when the reference was given to somebody else', async () => {
      network.override(`/memo/${REGISTRATION_HASH}`, { ...registration, registration_hash: 'D'.repeat(64) });

      expect(await getMemolessSwapUpdate(createSwap())).toEqual({ status: 'expired' });
    });

    it.each([
      ['swapping', txStatus()],
      ['swapping', txStatus({ planned: ['payout'], isSent: false })],
      ['swapping', txStatus({ planned: ['payout'], isPending: true })],
      ['done', txStatus({ planned: ['payout'] })],
      ['refunded', txStatus({ planned: ['refund'] })]
    ])('is %s after the deposit', async (status, response) => {
      network.override(`/memo/${REGISTRATION_HASH}`, { ...registration, used_by_txs: [DEPOSIT_HASH] });
      network.override('/tx/status/', response);

      expect(await getMemolessSwapUpdate(createSwap())).toMatchObject({ status, depositTxId: DEPOSIT_HASH, depositAmount: '1000020002' });
    });

    it('knows that a part of the deposit was refunded', async () => {
      network.override('/tx/status/', txStatus({ planned: ['refund', 'payout'] }));

      expect(await getMemolessSwapUpdate(createSwap({ depositTxId: DEPOSIT_HASH }))).toMatchObject({ status: 'done', output: '3810000', isPartlyRefunded: true });
    });

    it('never goes back to waiting when the used reference can not be tracked', async () => {
      network.override(`/memo/${REGISTRATION_HASH}`, { ...registration, used_by_txs: [DEPOSIT_HASH] });
      network.override('/tx/status/', { code: 3, message: 'fail to parse tx id' }, 400);

      expect(await getMemolessSwapUpdate(createSwap())).toMatchObject({ status: 'swapping', depositTxId: DEPOSIT_HASH });
    });

    it('recognises a transfer of somebody else', () => {
      expect(isDifferentDeposit(createSwap())).toBe(false);
      expect(isDifferentDeposit(createSwap({ depositAmount: '1000020002' }))).toBe(false);
      expect(isDifferentDeposit(createSwap({ depositAmount: '20002' }))).toBe(true);
    });
  });
});
