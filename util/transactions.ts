import { type AnyAsset, assetFromString, AssetType } from '@xchainjs/xchain-util';
import { THORChain } from '@xchainjs/xchain-thorchain';
import { MIDGARD_URL } from '~/api/thorchainEndpoints';
import type { SwapResult, ThorchainTransaction, ThorchainTransactionStatus, ThorchainTransactionType, TransactionCoin } from '~/types';
import { getChainForAsset } from '~/util';

/**
 * THORChain transactions of the wallet, also those made directly from other chains (for example a swap of BTC to LTC).
 * Midgard calls them actions.
 * https://gateway.liquify.com/chain/thorchain_midgard/v2/doc
 */
export const TRANSACTIONS_PER_PAGE = 10;
/** The highest limit allowed by Midgard */
const MAX_LIMIT = 50;

// Without a page token Midgard counts all transactions first, which takes even 12 seconds for a busy address.
// The highest possible token (int64) gives the same first page at once.
const FIRST_PAGE_TOKEN = '9223372036854775807';

// types of Midgard actions, all of them when empty
const filterTypes = {
  all: '',
  swaps: 'swap,limit_swap,refund',
  transfers: 'send',
  conversions: 'trade,secure'
};
export type TransactionFilter = keyof typeof filterTypes;
export const transactionFilters = Object.keys(filterTypes) as TransactionFilter[];

const transactionTypes: Record<string, ThorchainTransactionType> = {
  swap: 'swap',
  limit_swap: 'limitSwap',
  addLiquidity: 'addLiquidity',
  withdraw: 'withdrawLiquidity',
  runePoolDeposit: 'runePoolDeposit',
  runePoolWithdraw: 'runePoolWithdraw',
  bond: 'bond',
  unbond: 'unbond',
  rebond: 'rebond',
  tcy_claim: 'tcyClaim',
  tcy_stake: 'tcyStake',
  tcy_unstake: 'tcyUnstake',
  thorname: 'thorname',
  switch: 'switch',
  donate: 'donate',
  contract: 'contract',
  failed: 'failed'
};

interface MidgardCoin {
  asset: string;
  amount: string;
}
interface MidgardTransfer {
  address: string;
  coins: MidgardCoin[];
  txID: string;
  affiliate?: boolean;
}
interface MidgardMetadata {
  memo?: string;
  reason?: string;
  txType?: string;
  networkFees?: MidgardCoin[];
  liquidityFee?: string;
  swapSlip?: string;
  affiliateFee?: string;
  contractType?: string;
  funds?: string;
}
export interface MidgardAction {
  type: string;
  status: 'success' | 'pending' | 'failed';
  date: string;
  height: string;
  in: MidgardTransfer[];
  out: MidgardTransfer[];
  metadata: Record<string, MidgardMetadata>;
}
interface MidgardActions {
  actions: MidgardAction[];
  count?: string;
  meta: { nextPageToken: string };
}

/** Midgard names some assets differently than the rest of THORChain. */
export function parseAssetName(name: string): AnyAsset {
  const upperCaseName = name.toUpperCase();
  // tokens of THORChain apps, for example X/RUJI, would be recognised as synths
  const symbol = upperCaseName.replace(/^X\//, '');
  const asset = symbol === upperCaseName
    // deposits to secured assets have a dot before the contract address (ETH.USDC.0XA0B8...)
    ? assetFromString(upperCaseName.replace(/^(\w+\.\w+)\.(0X\w+)$/, '$1-$2'))
    : null;
  // names of native tokens come sometimes without the chain (TCY)
  return asset ?? { chain: THORChain, symbol, ticker: symbol, type: AssetType.NATIVE };
}

function mergeCoins(coins: MidgardCoin[]): TransactionCoin[] {
  const amounts = new Map<string, bigint>();
  coins.forEach(({ asset, amount }) => amounts.set(asset, (amounts.get(asset) ?? 0n) + BigInt(amount)));
  return [...amounts].map(([asset, amount]) => ({ asset: parseAssetName(asset), amount: amount.toString() }));
}

function getCoins(transfers: MidgardTransfer[]) {
  return mergeCoins(transfers.flatMap(({ coins }) => coins));
}

// coins sent to a contract are given as cosmos coins: 100rune,250eth-usdc-0xa0b8...
function parseFunds(funds = ''): MidgardCoin[] {
  return funds.split(',').map(coin => coin.match(/^(\d+)(.+)$/)).filter(match => !!match).map(([, amount, asset]) => ({ amount, asset }));
}

/** Payouts on THORChain are listed twice, the second time with the hash of the transaction. */
function getOutputs({ out }: MidgardAction) {
  const outputs = out.filter(({ affiliate }) => !affiliate);
  const getKey = ({ address, coins }: MidgardTransfer) => JSON.stringify([address, coins]);
  const outputsWithHash = new Set(outputs.filter(({ txID }) => txID).map(getKey));
  return outputs.filter(output => output.txID || !outputsWithHash.has(getKey(output)));
}

function getType({ type, in: inputs }: MidgardAction, metadata: MidgardMetadata, addresses: string[]): ThorchainTransactionType {
  const inputType = inputs[0]?.coins[0] && parseAssetName(inputs[0].coins[0].asset).type;
  switch (type) {
    case 'send':
      return inputs.some(({ address }) => addresses.includes(address)) ? 'sent' : 'received';
    case 'trade':
      return inputType === AssetType.TRADE ? 'tradeWithdraw' : 'tradeDeposit';
    case 'secure':
      return inputType === AssetType.SECURED ? 'securedWithdraw' : 'securedDeposit';
    case 'refund':
      if (metadata.memo?.startsWith('=<')) {
        return 'limitSwap';
      }
      return metadata.txType === 'swap' ? 'swap' : 'refund';
    default:
      return transactionTypes[type] ?? 'other';
  }
}

function getStatus({ type, status }: MidgardAction, spent: TransactionCoin[], reason = ''): ThorchainTransactionStatus {
  if (type === 'failed') {
    return 'failed';
  }
  if (type !== 'refund') {
    return status;
  }
  // the amount does not cover the fee of the payout, so nothing will be sent back, but Midgard leaves it pending
  if (reason.includes('fail to refund')) {
    return 'failed';
  }
  // Assets kept on THORChain are refunded at once, but Midgard waits for their payout on another chain,
  // which never comes, so their refunds stay pending forever.
  const isRefundedAtOnce = spent.every(({ asset }) => getChainForAsset(asset) === THORChain);
  return status === 'pending' && !isRefundedAtOnce ? 'pending' : 'refunded';
}

// The memo is the only place with the bought asset before the payout: =:BTC-BTC:thor1... It can be also a short code (=:b:...).
function getTargetAsset(memo = '') {
  const [, name = ''] = memo.split(':');
  return /[.~/-]/.test(name) ? parseAssetName(name) : undefined;
}

function toPercent(basisPoints?: string) {
  return Number(basisPoints) > 0 ? Number(basisPoints) / 100 : undefined;
}

export function parseAction(action: MidgardAction, addresses: string[]): Omit<ThorchainTransaction, 'id'> {
  // metadata are kept under the name of the action, but not always the same as its type (tcy_stake -> tcy)
  const metadata = Object.values(action.metadata ?? {})[0] ?? {};
  const type = getType(action, metadata, addresses);
  const outputs = getOutputs(action);
  const spent = type === 'contract' ? mergeCoins(parseFunds(metadata.funds)) : getCoins(action.in);
  let received = getCoins(outputs);
  if (type === 'received') {
    received = getCoins(outputs.filter(({ address }) => addresses.includes(address)));
  } else if (action.type === 'limit_swap') {
    received = getCoins(outputs.slice(0, 1)); // the requested amount, the real one is in a separate swap
  }
  const status = getStatus(action, spent, metadata.reason);
  // transfers which are not a part of a transaction have a hash made of zeros
  const [hash, ...otherHashes] = new Set([...action.in, ...outputs].map(({ txID }) => txID).filter(txID => /[^0]/.test(txID)));

  return {
    type,
    status,
    date: Math.floor(Number(action.date) / 1e6), // from nanoseconds
    height: action.height,
    // the other side of these transactions is not a payment: the same coins for the recipient or a technical dust amount
    spent: ['received', 'withdrawLiquidity'].includes(type) ? [] : spent,
    // When only a part of a swap is refunded, the refund has this part as the input. The other part is a separate swap,
    // but its payout is repeated here.
    received: ['sent', 'bond', 'rebond'].includes(type) || action.type === 'refund' ? [] : received,
    targetAsset: action.type === 'swap' && status === 'pending' && received.length === 0 ? getTargetAsset(metadata.memo) : undefined,
    from: action.in[0]?.address,
    to: outputs[0]?.address,
    hash,
    outboundHash: otherHashes[0],
    // Midgard gives a wrong fee of transfers: 0.2 of the sent asset, while THORChain takes 0.02 RUNE
    networkFees: action.type === 'send' ? [] : mergeCoins(metadata.networkFees ?? []),
    liquidityFee: Number(metadata.liquidityFee) > 0 ? metadata.liquidityFee : undefined,
    slip: toPercent(metadata.swapSlip),
    affiliateFee: toPercent(metadata.affiliateFee),
    memo: metadata.memo || undefined,
    reason: metadata.reason?.trim() || undefined,
    contract: metadata.contractType
  };
}

function fetchActions(address: string, filter: TransactionFilter, query: Record<string, string | number>) {
  const type = filterTypes[filter];
  return $fetch<MidgardActions>(`${MIDGARD_URL}/v2/actions`, { query: { address, ...(type && { type }), ...query } });
}

/**
 * A page starts with the block in which the previous one ended, because nothing can be added to an old block.
 * Counting from the newest transaction would move the page every time a new one arrives.
 */
export interface PageStart {
  height: string;
  /** Transactions of this block which are already on the previous pages */
  shownIds: string[];
  /** Addresses with older transactions */
  addresses: string[];
}

/** Page tokens of Midgard are the number of the block with 10 digits of the position in it. */
function getToken({ height }: PageStart) {
  return `${BigInt(height) + 1n}${'0'.repeat(10)}`;
}

/**
 * Midgard accepts many addresses in one request, but then it does not respond even for half a minute when they have
 * only a few transactions. That is why every address has its own request and the results are merged here.
 */
async function fetchHistory(address: string, filter: TransactionFilter, start?: PageStart) {
  const shownIds = start?.shownIds ?? [];
  const limit = Math.min(shownIds.length + TRANSACTIONS_PER_PAGE, MAX_LIMIT);
  const { actions } = await fetchActions(address, filter, { limit, nextPageToken: start ? getToken(start) : FIRST_PAGE_TOKEN });
  const usedKeys = new Map<string, number>();
  const items = actions.map((action) => {
    // An action between two addresses is in both histories, but only these fields are always the same:
    // the status and the payout can be already newer in one of the responses.
    const key = JSON.stringify([action.type, action.date, action.in]);
    const usedTimes = usedKeys.get(key) ?? 0; // one transaction can do the same thing many times
    usedKeys.set(key, usedTimes + 1);
    return { id: `${key}-${usedTimes}`, action };
  });
  return { address, items: items.filter(({ id }) => !shownIds.includes(id)), hasMore: actions.length === limit };
}

/** The newest actions are first. One between two addresses of the wallet is taken once. */
function mergeHistories(histories: Awaited<ReturnType<typeof fetchHistory>>[]) {
  const merged = new Map<string, MidgardAction>();
  histories.flatMap(({ items }) => items).forEach(({ id, action }) => {
    if (!merged.has(id) || merged.get(id).status === 'pending') {
      merged.set(id, action);
    }
  });
  return [...merged].map(([id, action]) => ({ id, action })).sort((a, b) => Number(b.action.height) - Number(a.action.height));
}

// A transfer to THORChain with a memo is an instruction (for example to swap the coins). It is listed twice: as a transfer and as its result.
function isRepeatedTransfer(action: MidgardAction, actions: MidgardAction[]) {
  const getMemo = ({ metadata }: MidgardAction) => Object.values(metadata ?? {})[0]?.memo;
  const getHash = (item: MidgardAction) => [...item.in, ...item.out].find(({ txID }) => txID)?.txID;
  return action.type === 'send' && !!getMemo(action)
    && actions.some(other => other.type !== 'send' && getHash(other) === getHash(action) && getMemo(other) === getMemo(action));
}

export async function fetchTransactions(addresses: string[], filter: TransactionFilter, start?: PageStart) {
  const histories = await Promise.all((start?.addresses ?? addresses).map(address => fetchHistory(address, filter, start)));
  const items = mergeHistories(histories);
  const page = items.slice(0, TRANSACTIONS_PER_PAGE);
  const olderIds = items.slice(TRANSACTIONS_PER_PAGE).map(({ id }) => id);
  const olderAddresses = histories.filter(history => history.hasMore || history.items.some(({ id }) => olderIds.includes(id))).map(({ address }) => address);

  const height = page[page.length - 1]?.action.height;
  const shownIds = page.filter(({ action }) => action.height === height).map(({ id }) => id);
  const nextPageStart: PageStart = {
    height,
    shownIds: start && start.height === height ? [...start.shownIds, ...shownIds] : shownIds,
    addresses: olderAddresses
  };
  const actions = page.map(({ action }) => action);
  return {
    transactions: page.filter(({ action }) => !isRepeatedTransfer(action, actions))
      .map(({ id, action }): ThorchainTransaction => ({ id, ...parseAction(action, addresses) })),
    nextPageStart: page.length > 0 && olderAddresses.length > 0 ? nextPageStart : undefined
  };
}

/** State of a swap which was sent by the wallet. It is undefined until THORChain receives the coins. */
export async function fetchSwap(hash: string): Promise<SwapResult | undefined> {
  const { actions } = await $fetch<MidgardActions>(`${MIDGARD_URL}/v2/actions`, { query: { txid: hash, limit: TRANSACTIONS_PER_PAGE, nextPageToken: FIRST_PAGE_TOKEN } });
  const [swap, refund, failed] = ['swap', 'refund', 'failed'].map(type => actions.find(action => action.type === type));
  const action = swap ?? refund ?? failed;
  // the price limit can be reached in the middle of a streaming swap, then the rest of the coins is refunded
  return action && { ...parseAction(action, []), isPartlyRefunded: !!swap && !!refund };
}

/** Returns null when there are too many transactions to count. It can take several seconds. */
export async function fetchTransactionsCount(addresses: string[], filter: TransactionFilter) {
  const histories = await Promise.all(addresses.map(async (address) => {
    const { actions, count } = await fetchActions(address, filter, { limit: MAX_LIMIT });
    return { address, actions, count: Number(count ?? -1) };
  }));
  if (histories.some(({ count }) => count < 0)) {
    return null;
  }
  // Transactions between two addresses of the wallet are in both histories. To count them once,
  // all transactions have to be known, except those of the address which has the most of them.
  const [longest, ...others] = histories.sort((a, b) => b.count - a.count);
  if (others.some(({ count, actions }) => count > actions.length)) {
    return null;
  }
  const isUsedIn = (action: MidgardAction, address: string) => [...action.in, ...action.out].some(transfer => transfer.address === address);
  return others.reduce((total, { actions }, index) => {
    const countedAddresses = [longest, ...others.slice(0, index)].map(({ address }) => address);
    return total + actions.filter(action => !countedAddresses.some(address => isUsedIn(action, address))).length;
  }, longest?.count ?? 0);
}
