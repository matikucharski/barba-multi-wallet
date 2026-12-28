import { describe, expect, it } from 'vitest';
import { findEntry, statusCapture } from '../helpers/replayNetwork';
import { getThorchainStatus, isMakingBlocks, THORCHAIN_ACTIONS } from '~/util/thorchainStatus';

const recordedMimir = findEntry('/mimir', statusCapture).body as Record<string, number>;
const recordedInbounds = findEntry('/inbound_addresses', statusCapture).body as any[];
const height = Number(findEntry('/mimir', statusCapture).headers['grpc-metadata-x-cosmos-block-height']);

describe('getThorchainStatus', () => {
  // all chains work, so every test pauses only what it checks
  const workingMimir = { ...recordedMimir, HALTSIGNINGGAIA: 0, HALTSIGNINGBTC: 0 };
  const workingInbounds = recordedInbounds.map(inbound => ({ ...inbound, halted: false, chain_trading_paused: false }));

  function getStatus(mimir = {}, inbound = {}, currentHeight = height) {
    return getThorchainStatus(
      { ...workingMimir, ...mimir },
      workingInbounds.map(item => item.chain === 'ETH' ? { ...item, ...inbound } : item),
      currentHeight
    );
  }
  const pausedOn = (chain: string, { chains }: ReturnType<typeof getStatus>) => chains.find(item => item.chain === chain).paused;

  it('reads paused chains from real responses', () => {
    const status = getThorchainStatus(recordedMimir, recordedInbounds, height);

    expect(status.network).toEqual([]);
    expect(status.chains).toHaveLength(13);
    expect(status.chains.filter(({ paused }) => paused.length)).toEqual([
      // only trading is paused, so trade assets can be withdrawn and are paid out
      { chain: 'BTC', paused: ['swap', 'securedDeposit', 'securedWithdraw', 'tradeDeposit'] },
      { chain: 'GAIA', paused: ['swap', 'payout', 'securedDeposit', 'securedWithdraw', 'tradeDeposit'] }
    ]);
  });

  it('reports nothing when everything works', () => {
    const status = getStatus();

    expect(status.network).toEqual([]);
    expect(status.chains.every(({ paused }) => paused.length === 0)).toBe(true);
  });

  it.each([
    ['HALTSIGNINGETH', ['payout']],
    ['HALTOUTBOUNDETH', ['payout']],
    ['SOLVENCYHALTETHCHAIN', ['payout']],
    ['HALTSECUREDDEPOSIT-ETH', ['securedDeposit']],
    ['HALTSECUREDWITHDRAW-ETH', ['securedWithdraw']],
    ['HALTTRADEDEPOSIT-ETH', ['tradeDeposit']],
    ['HALTTRADEWITHDRAW-ETH', ['tradeWithdraw']]
  ])('%s pauses actions of one chain', (key, paused) => {
    const status = getStatus({ [key]: 1 });

    expect(pausedOn('ETH', status)).toEqual(paused);
    expect(pausedOn('LTC', status)).toEqual([]);
    expect(status.network).toEqual([]);
  });

  it('stops only new swaps of a chain with new_swaps_paused', () => {
    expect(pausedOn('ETH', getStatus({}, { new_swaps_paused: true }))).toEqual(['swap']);
  });

  it.each([
    [{ HALTSIGNING: 1 }, ['payout']],
    [{ HALTOUTBOUND: 1 }, ['payout']],
    [{ HALTSECUREDGLOBAL: 1 }, ['securedSwap', 'securedDeposit', 'securedWithdraw']],
    [{ TRADEACCOUNTSENABLED: 0 }, ['tradeDeposit', 'tradeWithdraw']],
    [{ TRADEACCOUNTSDEPOSITENABLED: 0 }, ['tradeDeposit']],
    [{ HALTMEMOLESS: 1 }, ['memoless']],
    [{ HALTNEWSWAPS: 1 }, ['swap', 'memoless']],
    [{ HALTTRADING: 1 }, ['swap', 'securedDeposit', 'securedWithdraw', 'tradeDeposit', 'memoless']]
  ])('%j pauses all chains', (mimir, paused) => {
    expect(getStatus(mimir).network).toEqual(paused);
  });

  it('does not repeat a pause of all chains on every chain', () => {
    const status = getThorchainStatus(
      workingMimir,
      workingInbounds.map(inbound => ({ ...inbound, halted: true, global_trading_paused: true })),
      height
    );

    expect(status.network).toEqual(['swap', 'securedDeposit', 'securedWithdraw', 'tradeDeposit', 'memoless']);
    expect(status.chains.every(({ paused }) => paused.length === 0)).toBe(true);
  });

  it('pauses everything when all chains are halted', () => {
    expect(getStatus({ HALTCHAINGLOBAL: 1 }).network).toEqual([...THORCHAIN_ACTIONS]);
  });

  it('pauses only transactions made on THORChain when just this chain is halted', () => {
    const status = getStatus({ HALTTHORCHAIN: 1 });

    // swaps and deposits of coins sent from other chains still work, and they are paid out
    expect(status.network).toEqual(['securedSwap', 'tradeSwap', 'securedWithdraw', 'tradeWithdraw', 'memoless']);
    expect(status.chains.filter(({ paused }) => paused.length)).toEqual([{ chain: 'THOR', paused: ['swap'] }]);
  });

  it('pauses swaps of RUNE, which is not on the list of chains', () => {
    const status = getStatus({ HALTTHORTRADING: 1 });

    expect(status.network).toEqual([]);
    expect(status.chains.filter(({ paused }) => paused.length)).toEqual([{ chain: 'THOR', paused: ['swap'] }]);
  });

  it('treats a chain left out by THORChain as paused', () => {
    const mimir = { ...workingMimir, SOLVENCYHALTETHCHAIN: 1 };
    const status = getThorchainStatus(mimir, workingInbounds.filter(({ chain }) => chain !== 'ETH'), height);

    expect(status.chains.filter(({ paused }) => paused.length)).toEqual([
      { chain: 'ETH', paused: ['swap', 'payout', 'securedDeposit', 'securedWithdraw', 'tradeDeposit'] }
    ]);
  });

  it('treats all chains as paused when THORChain has no safe vault', () => {
    const status = getThorchainStatus(workingMimir, [], height);

    expect(status.chains.map(({ chain }) => chain)).toEqual(expect.arrayContaining(['BTC', 'ETH', 'LTC', 'GAIA']));
    expect(status.chains.every(({ paused }) => paused.includes('swap'))).toBe(true);
    // the global switch is known also without the list
    expect(getThorchainStatus({ ...workingMimir, HALTTRADING: 1 }, [], height).network).toContain('swap');
  });

  it('starts a pause at the given height', () => {
    expect(pausedOn('ETH', getStatus({ HALTSIGNINGETH: height + 1 }))).toEqual([]);
    expect(pausedOn('ETH', getStatus({ HALTSIGNINGETH: height }))).toEqual(['payout']);
    // the height is not known, so it is safer to report the pause
    expect(pausedOn('ETH', getStatus({ HALTSIGNINGETH: height + 1 }, {}, Infinity))).toEqual(['payout']);
  });

  it('ends a pause made by a node at the given height', () => {
    expect(recordedMimir.NODEPAUSECHAINGLOBAL).toBeGreaterThan(0); // an old one, it stays in mimir
    expect(getStatus().network).toEqual([]);
    expect(getStatus({}, {}, Infinity).network).toEqual([]);
    expect(getStatus({ NODEPAUSECHAINGLOBAL: height }).network).toEqual([...THORCHAIN_ACTIONS]);
    expect(getStatus({ NODEPAUSECHAINGLOBAL: height - 1 }).network).toEqual([]);
  });

  it('reports TCY, which has its own switch', () => {
    expect(getStatus().assets).toEqual([]);
    expect(getStatus({ HALTTCYTRADING: 1 }).assets).toEqual(['THOR.TCY']);
  });
});

describe('isMakingBlocks', () => {
  it('needs a new block between the responses, no matter which one is older', () => {
    expect(isMakingBlocks({ height: 10, time: 100 }, { height: 11, time: 106 })).toBe(true);
    expect(isMakingBlocks({ height: 11, time: 106 }, { height: 10, time: 100 })).toBe(true);
    expect(isMakingBlocks({ height: 10, time: 100 }, { height: 10, time: 106 })).toBe(false);
  });

  it('does not trust an old response, because THORChain could stop after it', () => {
    expect(isMakingBlocks({ height: 10, time: 100 }, { height: 11, time: 219 })).toBe(true);
    expect(isMakingBlocks({ height: 10, time: 100 }, { height: 11, time: 220 })).toBe(false);
  });

  it('does not know it without the headers', () => {
    expect(isMakingBlocks(null, { height: 10, time: 100 })).toBe(false);
    expect(isMakingBlocks(null, null)).toBe(false);
  });
});
