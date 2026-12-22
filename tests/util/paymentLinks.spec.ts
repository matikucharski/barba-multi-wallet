import { describe, expect, it } from 'vitest';
import { type AnyAsset, assetFromStringEx, assetToString } from '@xchainjs/xchain-util';
import { vaultOf } from '../helpers/memoless';
import { memolessSourceAssets } from '~/util/memolessAssets';
import { parseAmount } from '~/util/memolessSwap';
import { getMetaMaskLink, getPaymentLink } from '~/util/paymentLinks';
import { getAddressFromQrCode } from '~/util/qrCode';

const asset = (name: string) => assetFromStringEx(name) as AnyAsset;
const amount = 9_000_020_002n; // 90.00020002

describe('payment links', () => {
  it.each([
    ['BTC.BTC', 'bitcoin'],
    ['LTC.LTC', 'litecoin'],
    ['BCH.BCH', 'bitcoincash'],
    ['DOGE.DOGE', 'dogecoin'],
    ['ZEC.ZEC', 'zcash'],
    ['SOL.SOL', 'solana']
  ])('contain the address and the exact amount of %s', (name, scheme) => {
    const { chain } = asset(name);

    expect(getPaymentLink(asset(name), { address: vaultOf(chain), amount })).toBe(`${scheme}:${vaultOf(chain)}?amount=90.00020002`);
  });

  it('keep all digits of the reference', () => {
    expect(getPaymentLink(asset('BTC.BTC'), { address: 'bc1', amount: 100_010n })).toBe('bitcoin:bc1?amount=0.00100010');
  });

  it('do not repeat the prefix of a bitcoin cash address', () => {
    expect(getPaymentLink(asset('BCH.BCH'), { address: `bitcoincash:${vaultOf('BCH')}`, amount })).toBe(`bitcoincash:${vaultOf('BCH')}?amount=90.00020002`);
  });

  it('contain the amount of ETH in wei', () => {
    expect(getPaymentLink(asset('ETH.ETH'), { address: vaultOf('ETH'), amount })).toBe(`ethereum:${vaultOf('ETH')}@1?value=90000200020000000000`);
  });

  it.each(['AVAX.AVAX', 'BASE.ETH', 'BSC.BNB'])('are not made for %s, because some wallets would send ETH instead', (name) => {
    expect(getPaymentLink(asset(name), { address: vaultOf('ETH'), amount })).toBeNull();
  });

  it.each(['XRP.XRP', 'TRON.TRX'])('are not made for %s, which has no common format', (name) => {
    expect(getPaymentLink(asset(name), { address: vaultOf(asset(name).chain), amount })).toBeNull();
  });

  it.each(memolessSourceAssets.map(source => [assetToString(source), source] as const))('of %s are understood by our own scanner', (_name, source) => {
    const address = vaultOf(source.chain);
    const link = getPaymentLink(source, { address, amount });

    expect(getAddressFromQrCode(link ?? address)).toBe(address);
  });
});

describe('MetaMask links', () => {
  // the format which was tested with MetaMask on a phone
  it.each([
    ['ETH.ETH', 1],
    ['BASE.ETH', 8453],
    ['BSC.BNB', 56],
    ['AVAX.AVAX', 43114]
  ])('contain the network and the amount of %s in wei', (name, chainId) => {
    expect(getMetaMaskLink(asset(name), { address: vaultOf('ETH'), amount })).toBe(`https://link.metamask.io/send/${vaultOf('ETH')}@${chainId}?value=90000200020000000000`);
  });

  it('are not made for amounts which MetaMask can not read', () => {
    const address = vaultOf('AVAX');

    expect(getMetaMaskLink(asset('AVAX.AVAX'), { address, amount: parseAmount('999.99999999') })).toContain('?value=999999999990000000000');
    expect(getMetaMaskLink(asset('AVAX.AVAX'), { address, amount: parseAmount('1000') })).toBeNull();
  });

  it.each(['BTC.BTC', 'SOL.SOL', 'XRP.XRP', 'TRON.TRX', 'LTC.LTC', 'BCH.BCH', 'DOGE.DOGE', 'ZEC.ZEC'])('are not made for %s', (name) => {
    expect(getMetaMaskLink(asset(name), { address: vaultOf(asset(name).chain), amount })).toBeNull();
  });
});
