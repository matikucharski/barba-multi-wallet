import { type AnyAsset, assetFromString, AssetType } from '@xchainjs/xchain-util';
import { THORChain } from '@xchainjs/xchain-thorchain';
import { MIDGARD_URL } from '~/api/thorchainEndpoints';
import type { ThorchainTransaction, ThorchainTransactionStatus, ThorchainTransactionType, TransactionCoin } from '~/types';
import { getChainForAsset } from '~/util';

/**
 * History of a THORChain account. Midgard calls its entries actions.
 * https://gateway.liquify.com/chain/thorchain_midgard/v2/doc
 */
export const TRANSACTIONS_PER_PAGE = 10;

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

function getType({ type, in: inputs }: MidgardAction, metadata: MidgardMetadata, address: string): ThorchainTransactionType {
  const inputType = inputs[0]?.coins[0] && parseAssetName(inputs[0].coins[0].asset).type;
  switch (type) {
    case 'send':
      return inputs.some(input => input.address === address) ? 'sent' : 'received';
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

function getStatus({ type, status }: MidgardAction, spent: TransactionCoin[]): ThorchainTransactionStatus {
  if (type === 'failed') {
    return 'failed';
  }
  if (type !== 'refund') {
    return status;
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

export function parseAction(action: MidgardAction, address: string): Omit<ThorchainTransaction, 'id'> {
  // metadata are kept under the name of the action, but not always the same as its type (tcy_stake -> tcy)
  const metadata = Object.values(action.metadata ?? {})[0] ?? {};
  const type = getType(action, metadata, address);
  const outputs = getOutputs(action);
  const spent = type === 'contract' ? mergeCoins(parseFunds(metadata.funds)) : getCoins(action.in);
  let received = getCoins(outputs);
  if (type === 'received') {
    received = getCoins(outputs.filter(output => output.address === address));
  } else if (action.type === 'limit_swap') {
    received = getCoins(outputs.slice(0, 1)); // the requested amount, the real one is in a separate swap
  }
  const status = getStatus(action, spent);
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

// A transfer to THORChain with a memo is an instruction (for example to swap the coins). It is listed twice: as a transfer and as its result.
function isRepeatedTransfer(action: MidgardAction, actions: MidgardAction[]) {
  const getMemo = ({ metadata }: MidgardAction) => Object.values(metadata ?? {})[0]?.memo;
  const getHash = (item: MidgardAction) => [...item.in, ...item.out].find(({ txID }) => txID)?.txID;
  return action.type === 'send' && !!getMemo(action)
    && actions.some(other => other.type !== 'send' && getHash(other) === getHash(action) && getMemo(other) === getMemo(action));
}

/** Tokens of pages do not fit into a number, so they have to stay strings. */
export async function fetchTransactions(address: string, filter: TransactionFilter, pageToken = FIRST_PAGE_TOKEN) {
  const { actions, meta } = await fetchActions(address, filter, { limit: TRANSACTIONS_PER_PAGE, nextPageToken: pageToken });
  const usedIds = new Map<string, number>();
  const transactions = actions.filter(action => !isRepeatedTransfer(action, actions)).map((action): ThorchainTransaction => {
    const transaction = parseAction(action, address);
    const id = `${transaction.hash ?? transaction.height}-${action.type}`;
    const usedTimes = usedIds.get(id) ?? 0;
    usedIds.set(id, usedTimes + 1);
    return { id: `${id}-${usedTimes}`, ...transaction };
  });
  return {
    transactions,
    // the token is returned also with the last page
    nextPageToken: actions.length === TRANSACTIONS_PER_PAGE ? meta.nextPageToken : undefined
  };
}

/** Returns null when there are too many transactions for Midgard to count. It can take several seconds. */
export async function fetchTransactionsCount(address: string, filter: TransactionFilter) {
  // it needs the size of a page, because with a limit of 1 Midgard does not respond even for half a minute
  const { count: total } = await fetchActions(address, filter, { limit: TRANSACTIONS_PER_PAGE });
  const count = Number(total ?? -1);
  return count >= 0 ? count : null;
}
