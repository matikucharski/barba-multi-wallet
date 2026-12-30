import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { assetAmount, assetFromStringEx, assetToBase, assetToString, CryptoAmount } from '@xchainjs/xchain-util';
import { capture, replayNetwork } from '../helpers/replayNetwork';
import { createQuote, swapCapture } from '../helpers/swapQuote';
import { thorchainQuery } from '~/api/thorchainMidgard';

// the same parameters SwapForm passes for an estimate and for the swap itself
function quoteParams() {
  const fromAsset = assetFromStringEx(capture.swap.from.replace('.', '~'));
  return {
    fromAsset,
    amount: new CryptoAmount(assetToBase(assetAmount(Number(capture.swap.amount), 8)), fromAsset),
    destinationAsset: assetFromStringEx(capture.swap.to.replace('.', '~')),
    destinationAddress: capture.address,
    interfaceID: '888',
    liquidityToleranceBps: 300
  };
}

describe('swap quote for trade assets', () => {
  let network: ReturnType<typeof replayNetwork>;
  const recordedQuote = createQuote();

  beforeEach(() => {
    network = replayNetwork({ capture: swapCapture });
  });
  afterEach(() => {
    network.restore();
  });

  it('estimates a swap between two trade assets', async () => {
    const estimation = await thorchainQuery.quoteSwap(quoteParams());

    expect(estimation.txEstimate.errors).toEqual([]);
    expect(estimation.txEstimate.canSwap).toBe(true);
    expect(estimation.memo).toBe(recordedQuote.memo);
    expect(assetToString(estimation.txEstimate.netOutput.asset)).toBe('LTC~LTC');
    expect(estimation.txEstimate.netOutput.baseAmount.amount().toString()).toBe(recordedQuote.expected_amount_out);
    expect(estimation.txEstimate.totalSwapSeconds).toBe(recordedQuote.total_swap_seconds);
  });

  it('asks thornode for the quote with trade asset notation and base amount', async () => {
    await thorchainQuery.quoteSwap(quoteParams());

    const [quoteCall] = network.callsTo('/thorchain/quote/swap');
    const params = new URL(quoteCall.url).searchParams;
    expect(params.get('from_asset')).toBe('BTC~BTC');
    expect(params.get('to_asset')).toBe('LTC~LTC');
    expect(params.get('amount')).toBe('1000000');
    expect(params.get('destination')).toBe(capture.address);
    expect(params.get('liquidity_tolerance_bps')).toBe('300');
  });

  // Documents the current configuration: SwapForm does not pass an affiliate, so swaps are free of affiliate fee.
  // When an affiliate address is added to the swap this test has to be updated on purpose.
  it('charges no affiliate fee', async () => {
    const estimation = await thorchainQuery.quoteSwap(quoteParams());

    const params = new URL(network.callsTo('/thorchain/quote/swap')[0].url).searchParams;
    expect(params.has('affiliate')).toBe(false);
    expect(params.has('affiliate_bps')).toBe(false);
    expect(recordedQuote.fees.affiliate).toBe('0');
    expect(estimation.txEstimate.totalFees.affiliateFee.assetAmount.amount().toNumber()).toBe(0);
    expect(estimation.memo.split(':')).toHaveLength(4); // =:ASSET:DESTINATION:LIMIT, no affiliate part
  });

  it('reports thornode errors instead of an estimate', async () => {
    network.override('/thorchain/quote/swap', { error: 'trading is halted, can\'t process swap' });

    const estimation = await thorchainQuery.quoteSwap(quoteParams());

    expect(estimation.txEstimate.canSwap).toBe(false);
    expect(estimation.txEstimate.errors.join(' ')).toContain('trading is halted');
  });
});
