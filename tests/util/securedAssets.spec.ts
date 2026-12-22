import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type Asset,
  assetFromStringEx,
  assetToString,
  baseAmount,
  CryptoAmount,
  type SecuredAsset,
  SecuredCryptoAmount
} from '@xchainjs/xchain-util';
import type { Client as UTXOClient } from '@xchainjs/xchain-utxo';
import { findEntry, replayNetwork, securedAssetsCapture } from '../helpers/replayNetwork';
import {
  depositToSecuredAsset,
  estimateSecuredAssetDeposit,
  estimateSecuredAssetWithdraw,
  getLayer1Asset,
  withdrawFromSecuredAsset
} from '~/util/securedAssets';
import { getClientForChain, getWalletWithSeed } from '~/util/walletUtils';
import { thorClient } from '~/util/thorClient';

// public BIP39 test vector and addresses derived from it, never use it for real funds
const TEST_SEED = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const ADDRESSES = {
  THOR: 'thor1gm00vwsfcp48enm4uv9e5dhm37jtd0ye27wrx0',
  LTC: 'ltc1qjmxnz78nmc8nq77wuxh25n2es7rzm5c2rkk4wh',
  BCH: 'bitcoincash:qqyx49mu0kkn9ftfj6hje6g2wfer34yfnq5tahq3q6',
  ETH: '0x9858EfFD232B4033E47d90003D41EC34EcaEda94'
};
const USDC = 'ETH-USDC-0XA0B86991C6218B36C1D19D4A2E9EB0CE3606EB48';

const inboundAddresses = findEntry('/thorchain/inbound_addresses', securedAssetsCapture).body as any[];
const mimir = findEntry('/thorchain/mimir', securedAssetsCapture).body as Record<string, number>;
const height = findEntry('/thorchain/lastblock', securedAssetsCapture).body[0].thorchain as number;
const pools = findEntry('/thorchain/pools', securedAssetsCapture).body as any[];
const inboundOf = (chain: string) => inboundAddresses.find(inbound => inbound.chain === chain);

const securedAmount = (asset: string, amount: number) => new SecuredCryptoAmount(baseAmount(amount, 8), assetFromStringEx(asset) as SecuredAsset);
const layer1Amount = (asset: string, amount: number) => new CryptoAmount(baseAmount(amount, 8), assetFromStringEx(asset) as Asset);

describe('conversion of secured assets', () => {
  let network: ReturnType<typeof replayNetwork>;
  let ltcClient: UTXOClient;
  let now = Date.now();

  beforeEach(async () => {
    ltcClient = await getClientForChain('LTC') as UTXOClient;
    // xchainjs keeps pools and inbound addresses for a few seconds, so every test starts later than the previous one
    now += 60_000;
    vi.useFakeTimers({ toFake: ['Date'], now });
    network = replayNetwork({ capture: securedAssetsCapture });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    thorClient.purgeClient();
    ltcClient.purgeClient();
    network.restore();
  });

  it('knows L1 version of a secured asset', () => {
    expect(assetToString(getLayer1Asset(assetFromStringEx('LTC-LTC')))).toBe('LTC.LTC');
    expect(assetToString(getLayer1Asset(assetFromStringEx(USDC)))).toBe('ETH.USDC-0XA0B86991C6218B36C1D19D4A2E9EB0CE3606EB48');
  });

  describe('deposit', () => {
    it('goes to the current vault with the SECURE+ memo', async () => {
      const quote = await estimateSecuredAssetDeposit({ amount: layer1Amount('LTC.LTC', 50_000_000), address: ADDRESSES.THOR });

      expect(quote).toEqual({
        allowed: true,
        errors: [],
        memo: `SECURE+:${ADDRESSES.THOR}`,
        toAddress: inboundOf('LTC').address
      });
    });

    it('rejects an address of another chain', async () => {
      const quote = await estimateSecuredAssetDeposit({ amount: layer1Amount('LTC.LTC', 50_000_000), address: ADDRESSES.LTC });

      expect(quote.allowed).toBe(false);
      expect(quote.errors).toEqual(['Invalid THORChain address']);
    });

    it('rejects an amount which the vault would ignore', async () => {
      const dustThreshold = Number(inboundOf('LTC').dust_threshold);
      const atThreshold = await estimateSecuredAssetDeposit({ amount: layer1Amount('LTC.LTC', dustThreshold), address: ADDRESSES.THOR });
      const aboveThreshold = await estimateSecuredAssetDeposit({ amount: layer1Amount('LTC.LTC', dustThreshold + 1), address: ADDRESSES.THOR });

      expect(atThreshold.errors).toEqual(['Amount has to be higher than 0.001 LTC']);
      expect(aboveThreshold.allowed).toBe(true);
    });

    it('rejects a halted chain, a paused pool and a chain which needs the router contract', async () => {
      network.override('/thorchain/inbound_addresses', inboundAddresses.map(inbound => ({ ...inbound, halted: inbound.chain === 'LTC' })));
      network.override('/thorchain/pools', pools.map(pool => ({ ...pool, status: pool.asset === 'LTC.LTC' ? 'Staged' : pool.status })));

      const ltc = await estimateSecuredAssetDeposit({ amount: layer1Amount('LTC.LTC', 50_000_000), address: ADDRESSES.THOR });
      const eth = await estimateSecuredAssetDeposit({ amount: layer1Amount('ETH.ETH', 50_000_000), address: ADDRESSES.THOR });

      expect(ltc.errors).toEqual(['LTC chain is currently halted on THORChain, try again later', 'Pool of LTC.LTC is not available']);
      expect(eth.errors).toEqual(['Deposit from ETH chain is not supported']);
    });

    it('is sent as a regular L1 transfer', async () => {
      vi.spyOn(ltcClient, 'getFeeRates').mockResolvedValue({ average: 1, fast: 2, fastest: 10 });
      const transfer = vi.spyOn(ltcClient, 'transfer').mockResolvedValue('DEPOSITHASH');
      const wallet = await getWalletWithSeed(TEST_SEED, ['LTC']);

      const result = await depositToSecuredAsset(wallet, { amount: layer1Amount('LTC.LTC', 50_000_000), address: ADDRESSES.THOR });

      expect(result.hash).toBe('DEPOSITHASH');
      expect(result.url).toContain('DEPOSITHASH');
      expect(transfer).toHaveBeenCalledTimes(1);
      const [params] = transfer.mock.calls[0];
      expect(params).toMatchObject({ recipient: inboundOf('LTC').address, memo: `SECURE+:${ADDRESSES.THOR}`, feeRate: 2 });
      expect(params.amount.amount().toString()).toBe('50000000');
    });

    it('is not sent when it is not allowed', async () => {
      const transfer = vi.spyOn(ltcClient, 'transfer').mockResolvedValue('DEPOSITHASH');
      const wallet = await getWalletWithSeed(TEST_SEED, ['LTC']);

      await expect(depositToSecuredAsset(wallet, { amount: layer1Amount('LTC.LTC', 1000), address: ADDRESSES.THOR })).rejects.toThrow('Amount has to be higher than 0.001 LTC');
      expect(transfer).not.toHaveBeenCalled();
    });
  });

  describe('withdraw', () => {
    it('shows the outbound fee and uses the SECURE- memo', async () => {
      const quote = await estimateSecuredAssetWithdraw({ amount: securedAmount('LTC-LTC', 50_000_000), address: ADDRESSES.LTC });

      expect(quote.allowed).toBe(true);
      expect(quote.memo).toBe(`SECURE-:${ADDRESSES.LTC}`);
      expect(quote.outboundFee.baseAmount.amount().toString()).toBe(inboundOf('LTC').outbound_fee);
    });

    it('converts the fee of a token from the gas asset of its chain', async () => {
      const quote = await estimateSecuredAssetWithdraw({ amount: securedAmount(USDC, 5_000_000_000), address: ADDRESSES.ETH });
      const price = (asset: string) => {
        const pool = pools.find(({ asset: poolAsset }) => poolAsset === asset);
        return Number(pool.balance_rune) / Number(pool.balance_asset);
      };
      const expectedFee = Number(inboundOf('ETH').outbound_fee) * price('ETH.ETH') / price('ETH.USDC-0XA0B86991C6218B36C1D19D4A2E9EB0CE3606EB48');

      expect(quote.allowed).toBe(true);
      expect(quote.outboundFee.asset.ticker).toBe('USDC');
      expect(quote.outboundFee.baseAmount.amount().toNumber() / expectedFee).toBeCloseTo(1, 4);
    });

    it('does not break the memo with the prefix of BCH address', async () => {
      const quote = await estimateSecuredAssetWithdraw({ amount: securedAmount('BCH-BCH', 50_000_000), address: ADDRESSES.BCH });

      expect(quote.allowed).toBe(true);
      expect(quote.memo).toBe('SECURE-:qqyx49mu0kkn9ftfj6hje6g2wfer34yfnq5tahq3q6');
    });

    it('rejects an amount which does not cover the outbound fee', async () => {
      const quote = await estimateSecuredAssetWithdraw({ amount: securedAmount('LTC-LTC', Number(inboundOf('LTC').outbound_fee)), address: ADDRESSES.LTC });

      expect(quote.allowed).toBe(false);
      expect(quote.errors).toEqual([expect.stringContaining('Amount is too low to pay the outbound fee')]);
    });

    it('rejects a missing address and an address of another chain', async () => {
      const withoutAddress = await estimateSecuredAssetWithdraw({ amount: securedAmount('LTC-LTC', 50_000_000), address: undefined });
      const wrongAddress = await estimateSecuredAssetWithdraw({ amount: securedAmount('LTC-LTC', 50_000_000), address: ADDRESSES.THOR });

      expect(withoutAddress.allowed).toBe(false);
      expect(withoutAddress.errors).toContain('Destination address is required');
      expect(wrongAddress.allowed).toBe(false);
      expect(wrongAddress.errors).toEqual([expect.stringContaining('is not a valid address')]);
    });

    it('is sent as a THORChain deposit of the secured asset', async () => {
      const deposit = vi.spyOn(thorClient, 'deposit').mockResolvedValue('WITHDRAWHASH');
      const wallet = await getWalletWithSeed(TEST_SEED, ['THOR']);

      const result = await withdrawFromSecuredAsset(wallet, { amount: securedAmount('LTC-LTC', 50_000_000), address: ADDRESSES.LTC });

      expect(result).toEqual({ hash: 'WITHDRAWHASH', url: 'https://runescan.io/tx/WITHDRAWHASH' });
      expect(deposit).toHaveBeenCalledTimes(1);
      const [params] = deposit.mock.calls[0];
      expect(assetToString(params.asset)).toBe('LTC-LTC');
      expect(params.amount.amount().toString()).toBe('50000000');
      expect(params.memo).toBe(`SECURE-:${ADDRESSES.LTC}`);
    });

    it('is not sent when it is not allowed', async () => {
      const deposit = vi.spyOn(thorClient, 'deposit').mockResolvedValue('WITHDRAWHASH');
      const wallet = await getWalletWithSeed(TEST_SEED, ['THOR']);

      // GAIA chain was halted when the traffic was recorded
      await expect(withdrawFromSecuredAsset(wallet, { amount: securedAmount('GAIA-ATOM', 5_000_000_000), address: 'cosmos1zml2yga4s46mrfhc2knf46dfajptux0djqmc3r' })).rejects.toThrow('GAIA chain is currently halted');
      expect(deposit).not.toHaveBeenCalled();
    });
  });

  describe('halts of secured assets', () => {
    const deposit = () => estimateSecuredAssetDeposit({ amount: layer1Amount('LTC.LTC', 50_000_000), address: ADDRESSES.THOR });
    const withdraw = () => estimateSecuredAssetWithdraw({ amount: securedAmount('LTC-LTC', 50_000_000), address: ADDRESSES.LTC });

    it('global halt disables both directions', async () => {
      network.override('/thorchain/mimir', { ...mimir, HALTSECUREDGLOBAL: 1 });

      expect((await deposit()).errors).toEqual(['Secured assets are currently disabled on THORChain']);
      expect((await withdraw()).errors).toEqual(['Secured assets are currently disabled on THORChain']);
    });

    it('halt of a chain disables only the halted direction', async () => {
      network.override('/thorchain/mimir', { ...mimir, 'HALTSECUREDWITHDRAW-LTC': 1 });
      expect((await deposit()).allowed).toBe(true);
      expect((await withdraw()).errors).toEqual(['Withdraw of LTC secured assets is currently disabled on THORChain']);

      network.override('/thorchain/mimir', { ...mimir, 'HALTSECUREDDEPOSIT-LTC': 1 });
      expect((await deposit()).errors).toEqual(['Deposit of LTC secured assets is currently disabled on THORChain']);
      expect((await withdraw()).allowed).toBe(true);
    });

    it('starts at the block height set in mimir', async () => {
      network.override('/thorchain/mimir', { ...mimir, HALTSECUREDGLOBAL: height + 1 });
      expect((await withdraw()).allowed).toBe(true);

      network.override('/thorchain/mimir', { ...mimir, HALTSECUREDGLOBAL: height });
      expect((await withdraw()).allowed).toBe(false);
    });
  });
});
