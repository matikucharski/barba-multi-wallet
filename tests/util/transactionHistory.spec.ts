import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { fetchTransactions, fetchTransactionsCount, type MidgardAction, type PageStart } from '~/util/transactions';

// Addresses and hashes are made up. This Midgard works like the real one: histories are sorted from the newest action,
// a token points at the last action of the response and it is returned also with the last page.
const THOR = 'thor1wallet';
const DOGE = 'Dwallet';
const LTC = 'ltc1wallet';
const FIRST_TOKEN = '9223372036854775807';

describe('history of many addresses', () => {
  let actions: MidgardAction[];
  let requests: { address: string, limit: number }[];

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
      const history = actions.map((action, index) => ({ action, token: `${1000 - index}` }))
        .filter(({ action }) => [...action.in, ...action.out].some(transfer => transfer.address === address));
      const page = history.filter(({ token }) => !pageToken || BigInt(token) < BigInt(pageToken)).slice(0, limit);
      return HttpResponse.json({
        actions: page.map(({ action }) => action),
        ...(!pageToken && { count: `${history.length}` }),
        meta: { nextPageToken: page[page.length - 1]?.token ?? '' }
      }, { headers: { 'access-control-allow-origin': '*' } });
    })
  );

  beforeAll(() => server.listen());
  beforeEach(() => {
    requests = [];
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
      expect((await loadAllPages(addresses)).flat()).toEqual(actions.map(getHash));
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

    expect(nextPageStart).toEqual({ [THOR]: { token: FIRST_TOKEN, skip: 9 } });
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
