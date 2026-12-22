import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { fetchTransactions, fetchTransactionsCount, type MidgardAction, type PageStart } from '~/util/transactions';

// Addresses and hashes are made up. This Midgard works like the real one: histories are sorted from the newest action,
// a token points at the last action of the response (it starts with the number of its block) and it is returned also with the last page.
const THOR = 'thor1wallet';
const DOGE = 'Dwallet';
const LTC = 'ltc1wallet';

describe('history of many addresses', () => {
  let actions: MidgardAction[];
  let requests: { address: string, limit: number }[];
  /** Changes the response for one address, because every address is asked separately and Midgard can learn something new in the meantime */
  let changeAction: (action: MidgardAction, address: string) => MidgardAction;

  /** The higher the number of the block, the newer the action */
  function createAction(block: number, from: string, to: string, hash = `${from}-${block}`): MidgardAction {
    const createSide = (address: string, txID: string) => [{ address, coins: [{ asset: 'DOGE.DOGE', amount: '100000000' }], txID }];
    return { type: 'swap', status: 'success', date: `${1797955868829447584n + BigInt(block)}`, height: `${block}`, in: createSide(from, hash), out: createSide(to, ''), metadata: {} };
  }
  const createHistory = (address: string, blocks: number[]) => blocks.map(block => createAction(block, address, 'someone'));
  const range = (count: number, getBlock = (index: number) => index) => Array.from({ length: count }, (_, index) => getBlock(index));
  const getHash = (action: MidgardAction) => action.in[0].txID;

  async function loadAllPages(addresses: string[]) {
    const pages: string[][] = [];
    let start: PageStart;
    do {
      const { transactions, nextPageStart } = await fetchTransactions(addresses, 'all', start);
      pages.push(transactions.map(({ hash }) => hash));
      start = nextPageStart;
    } while (start && pages.length < 100);
    return pages;
  }

  const server = setupServer(
    http.get('*/v2/actions', ({ request }) => {
      const query = new URL(request.url).searchParams;
      const address = query.get('address');
      const limit = Number(query.get('limit'));
      const pageToken = query.get('nextPageToken');
      requests.push({ address, limit });
      const history = actions.map((action, index) => ({ action, token: `${BigInt(action.height) * 10n ** 10n + BigInt(actions.length - index)}` }))
        .filter(({ action }) => [...action.in, ...action.out].some(transfer => transfer.address === address));
      const page = history.filter(({ token }) => !pageToken || BigInt(token) < BigInt(pageToken)).slice(0, limit);
      return HttpResponse.json({
        actions: page.map(({ action }) => changeAction(action, address)),
        ...(!pageToken && { count: `${history.length}` }),
        meta: { nextPageToken: page[page.length - 1]?.token ?? '' }
      }, { headers: { 'access-control-allow-origin': '*' } });
    })
  );

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => {
    requests = [];
    changeAction = action => action;
  });
  afterAll(() => server.close());

  const setActions = (...newActions: MidgardAction[]) => {
    actions = newActions.sort((a, b) => Number(b.height) - Number(a.height));
  };

  it('is one list sorted by date, without gaps and repetitions', async () => {
    setActions(...createHistory(THOR, range(23, index => index * 3)), ...createHistory(DOGE, range(14, index => index * 4 + 1)), ...createHistory(LTC, [2]));

    const pages = await loadAllPages([THOR, DOGE, LTC]);

    expect(pages.flat()).toEqual(actions.map(getHash));
    expect(pages.map(({ length }) => length)).toEqual([10, 10, 10, 8]);
  });

  it('is requested for every address separately, because Midgard is too slow for many addresses at once', async () => {
    setActions(...createHistory(THOR, [1]), ...createHistory(DOGE, [2]));

    await fetchTransactions([THOR, DOGE], 'all');

    expect(requests).toEqual([{ address: THOR, limit: 10 }, { address: DOGE, limit: 10 }]);
  });

  it('shows a transaction between two addresses of the wallet once', async () => {
    setActions(...createHistory(THOR, range(12, index => index * 2)), ...range(12, index => index * 2 + 1).map(block => createAction(block, DOGE, THOR)));

    const pages = await loadAllPages([THOR, DOGE]);

    expect(pages.flat()).toEqual(actions.map(getHash));
  });

  it('keeps equal transactions of one block and does not repeat shared ones', async () => {
    const shared = createAction(5, DOGE, THOR);
    // three calls of an app contract in one transaction look the same
    actions = [createAction(5, THOR, 'someone', 'CALL'), createAction(5, THOR, 'someone', 'CALL'), createAction(5, THOR, 'someone', 'CALL'), shared, createAction(4, DOGE, 'someone')];

    for (const addresses of [[THOR, DOGE], [DOGE, THOR]]) {
      expect((await loadAllPages(addresses)).flat().sort()).toEqual(actions.map(getHash).sort());
    }
  });

  it('can be divided into pages inside of one block', async () => {
    actions = range(25).map(index => index % 3 === 0 ? createAction(5, DOGE, THOR, `SHARED-${index}`) : createAction(5, THOR, 'someone', `OWN-${index % 4}`));

    const pages = await loadAllPages([THOR, DOGE]);

    expect(pages.map(({ length }) => length)).toEqual([10, 10, 5]);
    expect(pages.flat().sort()).toEqual(actions.map(getHash).sort());
  });

  it('does not repeat a transaction when a new one arrives before the next page is loaded', async () => {
    setActions(...createHistory(THOR, range(15, index => index * 2)), ...createHistory(DOGE, range(15, index => index * 2 + 1)));
    const expected = actions.map(getHash);
    const firstPage = await fetchTransactions([THOR, DOGE], 'all');

    setActions(...actions, createAction(100, THOR, 'someone'), createAction(101, DOGE, THOR));
    const secondPage = await fetchTransactions([THOR, DOGE], 'all', firstPage.nextPageStart);

    expect([...firstPage.transactions, ...secondPage.transactions].map(({ hash }) => hash)).toEqual(expected.slice(0, 20));
  });

  it.each([[THOR, DOGE], [DOGE, THOR]])('shows the newer state of a swap which was finished between the requests (%s, %s)', async (...addresses) => {
    setActions(createAction(5, THOR, DOGE), createAction(4, THOR, 'someone'));
    changeAction = (action, address) => action.height === '5' && address === THOR ? { ...action, status: 'pending' } : action;

    const { transactions } = await fetchTransactions(addresses, 'all');

    expect(transactions.map(({ height, status }) => [height, status])).toEqual([['5', 'success'], ['4', 'success']]);
  });

  it('does not repeat a shared transaction which was just behind the loaded part of the other history', async () => {
    // LTC has 9 newer transactions and another one in the same block, so the shared one is the 11th
    const shared = createAction(5, DOGE, LTC);
    actions = [...createHistory(LTC, range(9, index => 20 - index)), createAction(5, LTC, 'someone'), shared, createAction(4, LTC, 'someone')];

    for (const addresses of [[DOGE, LTC], [LTC, DOGE]]) {
      const hashes = (await loadAllPages(addresses)).flat();
      expect(hashes.sort()).toEqual(actions.map(getHash).sort());
    }
  });

  it('works when one address has much less transactions than the other', async () => {
    // one of ten transactions belongs to DOGE, so its first response is enough for many pages
    setActions(...range(600).map(block => createAction(block, block % 10 === 0 ? DOGE : THOR, 'someone')));

    const pages = await loadAllPages([THOR, DOGE]);

    expect(pages.flat()).toEqual(actions.map(getHash));
    expect(Math.max(...requests.map(({ limit }) => limit))).toBeLessThanOrEqual(50);
  });

  it('does not ask again for addresses without older transactions', async () => {
    setActions(...createHistory(THOR, range(15)), ...createHistory(DOGE, [100]));
    const { nextPageStart } = await fetchTransactions([THOR, DOGE], 'all');

    expect(nextPageStart.addresses).toEqual([THOR]);
  });

  describe('number of transactions', () => {
    it('includes a transaction between two addresses of the wallet once', async () => {
      setActions(...createHistory(THOR, range(60)), ...createHistory(DOGE, [70, 71]), ...createHistory(LTC, [80]),
        createAction(90, DOGE, THOR), createAction(91, LTC, DOGE));

      expect(await fetchTransactionsCount([THOR, DOGE, LTC], 'all')).toBe(actions.length);
      expect(await fetchTransactionsCount([DOGE], 'all')).toBe(4);
    });

    it('is not known when shared transactions can not be recognized', async () => {
      setActions(...createHistory(THOR, range(60)), ...createHistory(DOGE, range(51)));

      expect(await fetchTransactionsCount([THOR, DOGE], 'all')).toBeNull();
    });
  });
});
