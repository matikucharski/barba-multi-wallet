import { describe, expect, it } from 'vitest';
import { assetFromStringEx } from '@xchainjs/xchain-util';
import { addShortPriceLimit, hasShortMemo, isPriceLimitValid, readPriceLimit, toBasisPoints } from '~/util/priceLimit';

describe('price limit', () => {
  // memos returned by THORNode on mainnet
  it.each([
    ['=:e:0x9858EfFD232B4033E47d90003D41EC34EcaEda94:2994233', 2994233n, false],
    ['=:AVAX.USDC:0x9858EfFD232B4033E47d90003D41EC34EcaEda94:37946924867/0/5', 37946924867n, true],
    ['=:LTC~LTC:thor166n4w5039meulfa3p6ydg60ve6ueac7tlt0jws:11301244358/3/0', 11301244358n, true],
    ['=:r:thor166n4w5039meulfa3p6ydg60ve6ueac7tlt0jws', 0n, false],
    ['=:r:thor166n4w5039meulfa3p6ydg60ve6ueac7tlt0jws:0/3/0', 0n, true],
    ['=:r:thor166n4w5039meulfa3p6ydg60ve6ueac7tlt0jws:25e5', 2500000n, false],
    ['', 0n, false]
  ])('is read from the memo %s', (memo, minOutput, isInParts) => {
    expect(readPriceLimit(memo)).toEqual({ minOutput, isInParts });
  });

  describe('in a memo without place for all its digits', () => {
    const TAPROOT = 'ltc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqpj6zg2';

    // the quotes come from mainnet
    it.each([
      ['a swap in parts', `=:l:${TAPROOT}:0/0/5`, 5_811_752_000n, `=:l:${TAPROOT}:563739e4/0/5`],
      ['a streaming swap', `=:l:${TAPROOT}:0/10/0`, 5_811_752_000n, `=:l:${TAPROOT}:56373e5/10/0`],
      ['a swap made at once', `=:l:${TAPROOT}`, 5_811_752_000n, `=:l:${TAPROOT}:5637399440`],
      ['a small limit which fits', `=:l:${TAPROOT}:0/0/5`, 1_000n, `=:l:${TAPROOT}:970/0/5`]
    ])('is written shorter for %s', (_name, memo, expectedOutput, result) => {
      expect(addShortPriceLimit(memo, expectedOutput, 300)).toBe(result);
      expect(result.length).toBeLessThanOrEqual(80);

      const exactLimit = Number(expectedOutput) * 0.97;
      const minOutput = Number(readPriceLimit(result).minOutput);
      expect(minOutput).toBeLessThanOrEqual(exactLimit);
      expect(minOutput).toBeGreaterThan(exactLimit * 0.999);
    });

    it('is not added when it would have to be rounded too much', () => {
      expect(addShortPriceLimit(`=:l:${TAPROOT}:0/1000/100`, 5_811_752_000n, 300)).toBeNull();
    });

    it('concerns only coins sent on UTXO chains', () => {
      const isShort = (asset: string) => hasShortMemo(assetFromStringEx(asset));
      expect(['BTC.BTC', 'DOGE.DOGE', 'BCH.BCH'].every(isShort)).toBe(true);
      expect(['BTC~BTC', 'BTC-BTC', 'ETH.ETH', 'THOR.RUNE'].some(isShort)).toBe(false);
    });
  });

  it('has to be reasonable', () => {
    expect([0.1, 3, 20].every(isPriceLimitValid)).toBe(true);
    // the last one is a cleared input
    expect([0, 0.05, 20.1, -1, NaN, '' as any].some(isPriceLimitValid)).toBe(false);
  });

  it('is sent as a whole number of basis points', () => {
    expect([0.1, 0.29, 3].map(toBasisPoints)).toEqual([10, 29, 300]);
  });
});
