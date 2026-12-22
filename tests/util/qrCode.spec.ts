import { describe, expect, it } from 'vitest';
import { getAddressFromQrCode } from '~/util/qrCode';

const EVM = '0x9858EfFD232B4033E47d90003D41EC34EcaEda94';
const BTC = 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu';
const XRP = 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh';
const BCH = 'qqyx49mu0kkn9ftfj6hje6g2wfer34yfnq5tahq3q6';

describe('address from a QR code', () => {
  it.each([
    ['an address', EVM, EVM],
    ['an address with spaces around', ` ${BTC}\n`, BTC],
    ['a bitcoin link', `bitcoin:${BTC}?amount=0.1&label=My%20wallet`, BTC],
    ['a bitcoin link in capital letters', `BITCOIN:${BTC.toUpperCase()}?AMOUNT=0.1`, BTC],
    ['a bitcoin address in capital letters', BTC.toUpperCase(), BTC],
    ['a legacy bitcoin address', 'bitcoin:1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa'],
    ['a bitcoin cash link', `bitcoincash:${BCH}`, BCH],
    ['a bitcoin cash link in capital letters', `BITCOINCASH:${BCH.toUpperCase()}`, BCH],
    ['an ethereum link', `ethereum:${EVM}`, EVM],
    ['an ethereum link with a chain', `ethereum:pay-${EVM}@43114?value=1e18`, EVM],
    ['an XRP link', `xrpl:${XRP}?amount=1`, XRP],
    ['a solana link', 'solana:HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk?amount=1', 'HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk']
  ])('is read from %s', (_name, text, address) => {
    expect(getAddressFromQrCode(text)).toBe(address);
  });

  it('is the recipient of a token transfer, never the token contract', () => {
    const usdc = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';

    expect(getAddressFromQrCode(`ethereum:${usdc}@1/transfer?address=${EVM}&uint256=1000000`)).toBe(EVM);
    expect(getAddressFromQrCode(`ethereum:${usdc}@1/approve?address=${EVM}`)).not.toBe(usdc);
    expect(getAddressFromQrCode(`ethereum:${usdc}@1/transfer`)).not.toBe(usdc);
  });

  it.each([
    ['an XRP address which needs a tag', `ripple:${XRP}?dt=12345`],
    ['a web page', 'https://example.com/pay?address=abc'],
    ['a solana request with a web page', 'solana:https://example.com/pay'],
    ['other text', 'hello world'],
    ['an empty code', '']
  ])('is not guessed from %s', (_name, text) => {
    expect(getAddressFromQrCode(text)).toBe(text);
  });
});
