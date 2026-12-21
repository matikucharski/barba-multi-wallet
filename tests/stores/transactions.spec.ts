import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AssetType } from '@xchainjs/xchain-util';
import { capture, findEntry, replayNetwork } from '../helpers/replayNetwork';
import { useWalletStore } from '~/stores/wallet';
import { useTransactionsStore } from '~/stores/transactions';

describe('transactions store', () => {
  let network: ReturnType<typeof replayNetwork>;
  let transactionsStore: ReturnType<typeof useTransactionsStore>;
  const recordedHistory = findEntry('/v2/actions').body;

  beforeEach(() => {
    network = replayNetwork();
    transactionsStore = useTransactionsStore();
    transactionsStore.$reset();
    useWalletStore().$patch({ thorAddress: capture.address });
  });
  afterEach(() => {
    network.restore();
  });

  it('asks Midgard for swaps of the wallet address', async () => {
    await transactionsStore.getTransactions();

    const [historyCall] = network.callsTo('/v2/actions');
    const params = new URL(historyCall.url).searchParams;
    expect(params.get('address')).toBe(capture.address);
    expect(params.get('type')).toBe('swap');
  });

  it('keeps the 6 latest swaps', async () => {
    await transactionsStore.getTransactions();

    expect(transactionsStore.transactions).toHaveLength(6);
    expect(transactionsStore.transactions.map(transaction => transaction.txHash))
      .toEqual(recordedHistory.actions.slice(0, 6).map((action: any) => action.in[0].txID));
  });

  it('parses swaps of trade assets for the transactions list', async () => {
    await transactionsStore.getTransactions();

    const [latestAction] = recordedHistory.actions;
    const [latest] = transactionsStore.getParsedTransactions;
    expect(latest.txId).toBe(latestAction.in[0].txID);
    expect(latest.status).toBe(latestAction.status);
    expect(latest.assetIn.type).toBe(AssetType.TRADE);
    expect(`${latest.assetIn.chain}~${latest.assetIn.symbol}`).toBe(latestAction.in[0].coins[0].asset);
    expect(Number(latest.amountIn)).toBeCloseTo(Number(latestAction.in[0].coins[0].amount) / 1e8, 8);
    expect(Number(latest.amountOut)).toBeGreaterThan(0);
  });

  it('counts the fetched swaps when Midgard does not know the total (count -1)', async () => {
    expect(recordedHistory.count).toBe('-1');

    await transactionsStore.getTransactions();

    expect(transactionsStore.numberOfTransactions).toBe(recordedHistory.actions.length);
  });

  it('uses the total number of swaps when Midgard returns it', async () => {
    network.override('/v2/actions', { ...recordedHistory, count: '123' });

    await transactionsStore.getTransactions();

    expect(transactionsStore.numberOfTransactions).toBe(123);
  });

  it('marks swaps which are still pending', async () => {
    const [latestAction, ...olderActions] = recordedHistory.actions;
    network.override('/v2/actions', { ...recordedHistory, actions: [{ ...latestAction, status: 'pending', out: [] }, ...olderActions] });

    await transactionsStore.getTransactions();

    expect(transactionsStore.isAnyPendingTransaction).toBe(true);
    expect(transactionsStore.getAllPendingTransactions).toHaveLength(1);
    expect(transactionsStore.getParsedTransactions[0].amountOut).toBeNull();
  });
});
