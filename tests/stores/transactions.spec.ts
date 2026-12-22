import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { replayNetwork, transactionsCapture as capture } from '../helpers/replayNetwork';
import { useTransactionsStore } from '~/stores/transactions';
import { useWalletStore } from '~/stores/wallet';

describe('transactions store', () => {
  let network: ReturnType<typeof replayNetwork>;
  let transactionsStore: ReturnType<typeof useTransactionsStore>;

  const recorded = (phase: string) => capture.entries.find(entry => entry.phase === phase).body;
  const hashes = (phase: string) => recorded(phase).actions.map((action: any) => action.in[0].txID);
  const loadedHashes = () => transactionsStore.transactions.map(({ hash }) => hash);
  // the second page starts with the block in which the first one ends, so its response repeats transactions of this block
  const { height: lastHeight } = recorded('first-page').actions[9];
  const secondPageToken = `${BigInt(lastHeight) + 1n}0000000000`;
  const repeatedCount = recorded('first-page').actions.filter(({ height }: any) => height === lastHeight).length;

  beforeEach(() => {
    // USD prices of transactions older than 40 days come from another api
    vi.useFakeTimers({ now: new Date(capture.capturedAt), toFake: ['Date'] });
    network = replayNetwork({ capture });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    transactionsStore = useTransactionsStore();
    transactionsStore.clear();
    useWalletStore().$patch({ thorAddress: capture.address });
  });
  afterEach(async () => {
    await flushPromises();
    vi.restoreAllMocks();
    vi.useRealTimers();
    transactionsStore.clear();
    useWalletStore().$reset();
    network.restore();
  });

  it('loads the latest transactions of all kinds', async () => {
    await transactionsStore.loadTransactions();

    expect(loadedHashes()).toEqual(hashes('first-page'));
    expect(new Set(transactionsStore.transactions.map(({ id }) => id)).size).toBe(10);
    expect(new URL(network.callsTo('/v2/actions')[0].url).searchParams.has('type')).toBe(false);
    expect(transactionsStore).toMatchObject({ page: 0, isLoading: false, hasError: false, hasNextPage: true });
  });

  it('always asks for a page with a token, because without it Midgard counts transactions for several seconds', async () => {
    await transactionsStore.loadTransactions();

    // the second request is the counting itself, nothing waits for it
    const tokens = network.callsTo('/v2/actions').map(({ url }) => new URL(url).searchParams.get('nextPageToken'));
    expect(tokens.sort()).toEqual(['9223372036854775807', null].sort());
  });

  it('does not treat finished refunds as pending', async () => {
    // Midgard waits for a payout on another chain, which never comes for assets kept on THORChain
    const [{ date, height }] = recorded('first-page').actions;
    const refunded = [{ address: capture.address, coins: [{ asset: 'THOR.RUNE', amount: '1000000000' }], txID: 'A20D30E7' }];
    const refund = { type: 'refund', status: 'pending', date, height, in: refunded, out: [] as object[], metadata: {} };
    network.override('/v2/actions', { actions: [refund], count: '1', meta: { nextPageToken: '1' } });

    await transactionsStore.loadTransactions();

    expect(transactionsStore.transactions[0].status).toBe('refunded');
    expect(transactionsStore.isAnyPendingTransaction).toBe(false);
  });

  it('notices a pending transaction', async () => {
    const [latest, ...older] = recorded('first-page').actions;
    network.override('/v2/actions', { ...recorded('first-page'), actions: [{ ...latest, type: 'swap', status: 'pending', out: [] }, ...older] });

    await transactionsStore.loadTransactions();

    expect(transactionsStore.isAnyPendingTransaction).toBe(true);
  });

  describe('USD values', () => {
    const [{ height, date }] = recorded('first-page').actions;
    const runePrice = Number(capture.entries.find(({ url }) => url.endsWith(`network?height=${height}`)).body.rune_price_in_tor) / 1e8;
    async function loadTransfer(type: string, metadata = {}) {
      const createSide = (address: string) => [{ address, coins: [{ asset: 'THOR.RUNE', amount: '1000000000' }], txID: 'A20D30E7' }];
      const action = { type, status: 'success', date, height, in: createSide(capture.address), out: createSide('thor1other'), metadata };
      network.override('/v2/actions', { actions: [action], count: '1', meta: { nextPageToken: '1' } });
      await transactionsStore.loadTransactions();
      await flushPromises();
      return transactionsStore.transactions[0];
    }

    it('are calculated with the price from the block of the transaction', async () => {
      expect((await loadTransfer('send')).spent[0].usdValue).toBeCloseTo(10 * runePrice);
    });

    it('are known for all recorded swaps and refunds', async () => {
      await transactionsStore.loadTransactions();

      const coins = () => transactionsStore.transactions.flatMap(({ spent, received }) => [...spent, ...received]);
      await expect.poll(() => coins().every(({ usdValue }) => usdValue > 0)).toBe(true);
    });

    it('are not given for failed transactions', async () => {
      expect((await loadTransfer('failed')).spent[0].usdValue).toBeUndefined();
    });

    it('do not break the list when prices can not be loaded', async () => {
      network.override('/thorchain/', 'error', 400);
      await transactionsStore.loadTransactions();

      expect(transactionsStore).toMatchObject({ hasError: false, isLoading: false });
      expect(transactionsStore.transactions).toHaveLength(10);
    });
  });

  describe('transfer which is an instruction for THORChain', () => {
    const [{ height, date }] = recorded('first-page').actions;
    const createAction = (type: string, memo: string, metadataName = type) => ({
      type,
      status: 'success',
      date,
      height,
      in: [{ address: capture.address, coins: [{ asset: 'THOR.RUNE', amount: '1000000000' }], txID: 'A20D30E7' }],
      out: [] as object[],
      metadata: { [metadataName]: { memo } }
    });
    async function loadTypes(actions: object[]) {
      network.override('/v2/actions', { actions, count: '2', meta: { nextPageToken: '1' } });
      await transactionsStore.loadTransactions();
      return transactionsStore.transactions.map(({ type }) => type);
    }

    it('is not repeated next to its result', async () => {
      expect(await loadTypes([createAction('swap', '=:THOR.RUJI:thor1'), createAction('send', '=:THOR.RUJI:thor1')])).toEqual(['swap']);
      expect(await loadTypes([createAction('tcy_stake', 'tcy+', 'tcy'), createAction('send', 'tcy+')])).toEqual(['tcyStake']);
    });

    it('is shown when it has no result or is a separate transfer', async () => {
      expect(await loadTypes([createAction('send', '=:THOR.RUJI:thor1')])).toEqual(['sent']);
      expect(await loadTypes([createAction('swap', '=:THOR.RUJI:thor1'), createAction('send', '')])).toEqual(['swap', 'sent']);
    });
  });

  describe('pages', () => {
    it('go forward and back', async () => {
      await transactionsStore.loadTransactions();
      await transactionsStore.loadPage(1);

      expect(transactionsStore.page).toBe(1);
      expect(loadedHashes()).toEqual(hashes('second-page').slice(repeatedCount));
      // the token is higher than Number.MAX_SAFE_INTEGER, so it can not be converted to a number
      expect(network.callsTo(`nextPageToken=${secondPageToken}`)).toHaveLength(1);
      expect(Number.isSafeInteger(Number(secondPageToken))).toBe(false);

      await transactionsStore.loadPage(0);

      expect(transactionsStore.page).toBe(0);
      expect(loadedHashes()).toEqual(hashes('first-page'));
      expect(transactionsStore.hasNextPage).toBe(true);
    });

    it('end with a page which is not full', async () => {
      await transactionsStore.loadTransactions();
      network.override(`nextPageToken=${secondPageToken}`, { ...recorded('second-page'), actions: recorded('second-page').actions.slice(0, repeatedCount + 3) });

      await transactionsStore.loadPage(1);

      expect(transactionsStore.transactions).toHaveLength(3);
      expect(transactionsStore.hasNextPage).toBe(false);
    });

    it('do not show an empty page after a full last one', async () => {
      await transactionsStore.loadTransactions();
      network.override(`nextPageToken=${secondPageToken}`, { ...recorded('second-page'), actions: [] });

      await transactionsStore.loadPage(1);

      expect(transactionsStore).toMatchObject({ page: 0, hasNextPage: false, isLoading: false });
      expect(loadedHashes()).toEqual(hashes('first-page'));
    });

    it('are counted when Midgard knows the total', async () => {
      network.override('/v2/actions', { ...recorded('first-page'), count: '25' });

      await transactionsStore.loadTransactions();
      await expect.poll(() => transactionsStore.totals.all).toBe(25);

      expect(transactionsStore.pageCount).toBe(3);
    });

    it('are not counted when Midgard does not know the total (count -1)', async () => {
      expect(recorded('total').count).toBe('-1');

      await transactionsStore.loadTransactions();
      await expect.poll(() => transactionsStore.totals.all).toBeNull();

      expect(transactionsStore.pageCount).toBeNull();
    });

    it('start from the beginning after the filter is changed', async () => {
      await transactionsStore.loadTransactions();
      await transactionsStore.loadPage(1);
      await transactionsStore.loadTransactions('transfers');

      expect(transactionsStore).toMatchObject({ filter: 'transfers', page: 0 });
      expect(loadedHashes()).toEqual(hashes('transfers'));
      expect(transactionsStore.transactions.every(({ type }) => ['sent', 'received'].includes(type))).toBe(true);
    });

    it('stay unchanged when the next one can not be loaded', async () => {
      await transactionsStore.loadTransactions();
      network.override(`nextPageToken=${secondPageToken}`, 'error', 400);

      await transactionsStore.loadPage(1);

      expect(transactionsStore).toMatchObject({ page: 0, hasError: true, isLoading: false });
      expect(loadedHashes()).toEqual(hashes('first-page'));

      await transactionsStore.refreshPage();
      expect(transactionsStore.hasError).toBe(false);
    });
  });

  describe('other chains', () => {
    const DOGE_ADDRESS = 'Dwallet';
    const [newest, ...older] = recorded('first-page').actions;
    const dogeSwap = { ...newest, type: 'swap', status: 'success', in: [{ address: DOGE_ADDRESS, coins: [{ asset: 'DOGE.DOGE', amount: '500000000' }], txID: 'D06E' }], out: [] as object[] };

    beforeEach(() => {
      network.restore();
      // the same requests with the address of DOGE have only one transaction in the response
      const dogeEntries = capture.entries.filter(({ url }) => url.includes('/v2/actions'))
        .map(entry => ({ ...entry, url: entry.url.replace(capture.address, DOGE_ADDRESS), body: { actions: [dogeSwap], count: '1', meta: { nextPageToken: '1' } } }));
      const runePrice = capture.entries.find(({ url }) => url.endsWith(`/network?height=${newest.height}`));
      const dogePrice = { ...runePrice, url: runePrice.url.replace('/network', '/pool/DOGE.DOGE'), body: { asset_tor_price: '4700000' } };
      network = replayNetwork({ capture: { ...capture, entries: [...capture.entries, ...dogeEntries, dogePrice] } });
      useWalletStore().$patch({ dogeAddress: DOGE_ADDRESS, ltcAddress: 'ltc1wallet' });
    });

    const requestedAddresses = () => new Set(network.callsTo('/v2/actions').map(({ url }) => new URL(url).searchParams.get('address')));

    it('are included when they are enabled in settings', async () => {
      useWalletStore().$patch({ chainsToShow: ['THOR', 'DOGE'] });
      await transactionsStore.loadTransactions();

      expect(requestedAddresses()).toEqual(new Set([capture.address, DOGE_ADDRESS]));
      expect(loadedHashes()).toContain('D06E');
      expect(loadedHashes()).toHaveLength(older.length + 1);
    });

    it('are not requested when they are disabled', async () => {
      await transactionsStore.loadTransactions();

      expect(requestedAddresses()).toEqual(new Set([capture.address]));
      expect(loadedHashes()).toEqual(hashes('first-page'));
    });
  });

  it('ignores a late response after the wallet is closed', async () => {
    const loading = transactionsStore.loadTransactions();
    useWalletStore().logoutAndPersistKeystore();
    await loading;
    await flushPromises();

    expect(transactionsStore.transactions).toEqual([]);
    expect(transactionsStore.totals).toEqual({});
  });

  it('asks for nothing without a THORChain address', async () => {
    useWalletStore().$patch({ thorAddress: null });

    await transactionsStore.loadTransactions();

    expect(network.calls).toEqual([]);
    expect(transactionsStore.isLoading).toBe(false);
  });
});
