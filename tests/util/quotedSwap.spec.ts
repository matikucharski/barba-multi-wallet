import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assetAmount, assetFromStringEx, assetToBase, CryptoAmount } from '@xchainjs/xchain-util';
import { capture, replayNetwork } from '../helpers/replayNetwork';
import { createQuote, swapCapture } from '../helpers/swapQuote';
import { thorchainQuery } from '~/api/thorchainMidgard';
import { QuotedSwapAMM } from '~/util/quotedSwap';

describe('sending a quoted swap', () => {
  let network: ReturnType<typeof replayNetwork>;
  const wallet = { deposit: vi.fn(), getExplorerTxUrl: vi.fn() };
  const fromAsset = assetFromStringEx('BTC~BTC') as any;
  const params = {
    fromAsset,
    amount: new CryptoAmount(assetToBase(assetAmount(0.01, 8)), fromAsset),
    destinationAsset: assetFromStringEx('LTC~LTC') as any,
    destinationAddress: capture.address,
    liquidityToleranceBps: 300
  };
  const swap = (memo: string) => new QuotedSwapAMM(thorchainQuery, wallet as any, memo).doSwap(params);

  beforeEach(() => {
    network = replayNetwork({ capture: swapCapture });
    wallet.deposit.mockReset().mockResolvedValue('SWAPHASH');
  });
  afterEach(() => {
    network.restore();
  });

  it('keeps the price limit accepted by the user when the price has dropped', async () => {
    const { memo } = createQuote();
    const newQuote = createQuote({ expectedOutput: 1_060_000_000 });
    expect(newQuote.memo).not.toBe(memo);
    network.override('/thorchain/quote/swap', newQuote);

    await expect(swap(memo)).resolves.toMatchObject({ hash: 'SWAPHASH' });

    expect(wallet.deposit).toHaveBeenCalledTimes(1);
    expect(wallet.deposit.mock.calls[0][0].memo).toBe(memo);
    expect(wallet.deposit.mock.calls[0][0].amount.amount().toString()).toBe('1000000');
  });

  it('sends nothing when the swap is not possible any more', async () => {
    network.override('/thorchain/quote/swap', { error: 'trading is halted, can\'t process swap' });

    await expect(swap(createQuote().memo)).rejects.toThrow('trading is halted');

    expect(wallet.deposit).not.toHaveBeenCalled();
  });
});
