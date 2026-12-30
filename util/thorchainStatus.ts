import { THORChain } from '@xchainjs/xchain-thorchain';
import { type AnyAsset, AssetType } from '@xchainjs/xchain-util';
import { THORCHAIN_RPC_URL, THORNODE_URL } from '~/api/thorchainEndpoints';
import { getPoolName } from '~/util';
import { allAssets } from '~/util/whitelistedAssets';

/**
 * What is paused on THORChain right now, read with two requests:
 * - /inbound_addresses is the decision of THORNode itself about trading on every chain,
 * - /mimir has switches of all the other actions (payouts, deposits, withdrawals...).
 * Rules of the switches come from the code of THORNode:
 * https://gitlab.com/thorchain/thornode/-/blob/develop/docs/mimir.md
 * https://gitlab.com/thorchain/thornode/-/blob/develop/docs/concepts/network-halts.md
 */
export const THORCHAIN_ACTIONS = [
  'swap', 'securedSwap', 'tradeSwap', 'payout', 'securedDeposit', 'securedWithdraw', 'tradeDeposit', 'tradeWithdraw', 'memoless'
] as const;
/** Payout is a transfer of coins from THORChain to another chain: after a swap to L1, a withdrawal or a refund. */
export type ThorchainAction = typeof THORCHAIN_ACTIONS[number];

export interface ThorchainStatus {
  /** Actions paused on all chains */
  network: ThorchainAction[];
  /** All chains connected to THORChain, with actions which are paused only there */
  chains: { chain: string, paused: ThorchainAction[] }[];
  /** Names of pools of single assets which can not be swapped */
  assets: string[];
}
export interface SeenBlock {
  height: number;
  /** Time (in seconds) of the response with this height */
  time: number;
}

type Mimir = Record<string, number>;
export interface InboundAddress {
  chain: string;
  halted: boolean;
  global_trading_paused: boolean;
  chain_trading_paused: boolean;
  /** Not known by older versions of THORNode */
  new_swaps_paused?: boolean;
}

const walletChains = [...new Set(allAssets.map(({ chain }) => chain))];

/** Height is Infinity when it is not known, then also a pause planned for later counts as active. */
export function getThorchainStatus(mimir: Mimir, inbounds: InboundAddress[], height: number): ThorchainStatus {
  // the value is a block height which the pause starts from, 0 means there is no pause
  const isActive = (key: string) => {
    const startHeight = Number(mimir[key] ?? 0);
    return startHeight > 0 && startHeight <= height;
  };
  // a pause made by a single node is the only one which lasts UNTIL the given height, old values stay in mimir
  const isPausedByNode = Number(mimir.NODEPAUSECHAINGLOBAL ?? 0) >= height;
  // THORNode leaves out chains whose all vaults are insolvent or compromised, and then even the whole list can be empty
  const chainNames = [...new Set([...inbounds.map(({ chain }) => chain), ...walletChains])];

  if (isPausedByNode || isActive('HALTCHAINGLOBAL')) {
    return { network: [...THORCHAIN_ACTIONS], chains: chainNames.map(chain => ({ chain, paused: [] as ThorchainAction[] })), assets: [] };
  }

  // refuses only transactions made on THORChain itself. Coins sent from other chains are still accepted, and paid out
  const isThorchainHalted = isActive('HALTTHORCHAIN');
  const isTradingPaused = isActive('HALTTRADING') || inbounds.some(inbound => inbound.global_trading_paused);
  const isSwapPaused = isTradingPaused || isActive('HALTNEWSWAPS');
  const areSecuredAssetsDisabled = isActive('HALTSECUREDGLOBAL');
  const areTradeAccountsDisabled = !(Number(mimir.TRADEACCOUNTSENABLED) > 0);
  const network = toList({
    swap: isSwapPaused,
    securedSwap: !isSwapPaused && (areSecuredAssetsDisabled || isThorchainHalted),
    tradeSwap: !isSwapPaused && isThorchainHalted,
    payout: isActive('HALTSIGNING') || isActive('HALTOUTBOUND'),
    securedDeposit: isTradingPaused || areSecuredAssetsDisabled,
    securedWithdraw: isTradingPaused || areSecuredAssetsDisabled || isThorchainHalted,
    tradeDeposit: isTradingPaused || areTradeAccountsDisabled || Number(mimir.TRADEACCOUNTSDEPOSITENABLED ?? 1) <= 0,
    tradeWithdraw: areTradeAccountsDisabled || isThorchainHalted,
    memoless: isSwapPaused || isThorchainHalted || Number(mimir.HALTMEMOLESS ?? 0) > 0
  });

  const chains = chainNames.map((chain) => {
    const inbound = inbounds.find(item => item.chain === chain);
    // the wallet refuses deposits and withdrawals of secured assets when trading is paused.
    // Trade assets still can be withdrawn then
    const isHalted = !inbound || inbound.halted || inbound.chain_trading_paused;
    const paused = toList({
      swap: isHalted || !!inbound.new_swaps_paused,
      // coins of a halted chain are not sent out as well
      payout: [`HALTSIGNING${chain}`, `HALTOUTBOUND${chain}`, `HALT${chain}CHAIN`, `SOLVENCYHALT${chain}CHAIN`].some(isActive),
      securedDeposit: isHalted || isActive(`HALTSECUREDDEPOSIT-${chain}`),
      securedWithdraw: isHalted || isActive(`HALTSECUREDWITHDRAW-${chain}`),
      tradeDeposit: isHalted || isActive(`HALTTRADEDEPOSIT-${chain}`),
      tradeWithdraw: isActive(`HALTTRADEWITHDRAW-${chain}`)
    });
    return { chain, paused: paused.filter(action => !network.includes(action)) };
  });
  // RUNE has no inbound address
  if (!isSwapPaused && (isThorchainHalted || isActive('HALTTHORTRADING'))) {
    chains.unshift({ chain: THORChain, paused: ['swap'] });
  }

  return { network, chains, assets: isActive('HALTTCYTRADING') ? ['THOR.TCY'] : [] };
}

function toList(actions: Partial<Record<ThorchainAction, boolean>>) {
  return THORCHAIN_ACTIONS.filter(action => actions[action]);
}

// swaps of these assets can be paused separately from swaps of L1 assets
const swapsOfType = {
  [AssetType.SECURED]: 'securedSwap',
  [AssetType.TRADE]: 'tradeSwap'
} as Partial<Record<AssetType, ThorchainAction>>;

/** A pause of all swaps is listed once, without separate swaps of trade and secured assets. */
export function isEverythingPaused({ network }: ThorchainStatus) {
  const separateSwaps = Object.values(swapsOfType);
  return THORCHAIN_ACTIONS.every(action => network.includes(action) || (network.includes('swap') && separateSwaps.includes(action)));
}

/** Without the asset it tells if the action is paused on all chains. Trade and secured assets belong to their L1 chain. */
export function isActionPaused({ network, chains, assets }: ThorchainStatus, action: ThorchainAction, asset?: AnyAsset): boolean {
  // assets of THORChain never leave it, so they do not wait for a payout
  if (action === 'payout' && asset?.chain === THORChain) {
    return false;
  }
  if (network.includes(action)) {
    return true;
  }
  return !!asset && (
    !!chains.find(({ chain }) => chain === asset.chain)?.paused.includes(action)
    || (action === 'swap' && (assets.includes(getPoolName(asset)) || network.includes(swapsOfType[asset.type])))
  );
}

// a block takes about 6 seconds, but the gateway can keep a response of mimir for up to 2 minutes
const STALL_SECONDS = 120;

/** A new block has appeared between two responses, so THORChain works. */
export function isMakingBlocks(first: SeenBlock | null, second: SeenBlock | null) {
  if (!first || !second) {
    return false;
  }
  const [older, newer] = first.time <= second.time ? [first, second] : [second, first];
  return newer.height > older.height && newer.time - older.time < STALL_SECONDS;
}

interface RpcStatus {
  result: { sync_info: { latest_block_height: string, latest_block_time: string, catching_up: boolean } };
}

/**
 * The other endpoints respond normally when THORChain stops, only the time of the last block shows it.
 * Returns null when it is not known.
 */
async function isLastBlockOld(newestBlock: SeenBlock | null) {
  if (!newestBlock) {
    return null; // time of the device can be wrong, so the block is not compared with it
  }
  try {
    const { result: { sync_info: lastBlock } } = await $fetch<RpcStatus>(`${THORCHAIN_RPC_URL}/status`);
    // a node which is behind the others tells nothing about the whole network
    if (lastBlock.catching_up || Number(lastBlock.latest_block_height) < newestBlock.height) {
      return null;
    }
    // nanoseconds are cut, because not every browser can parse them
    const blockTime = Date.parse(`${lastBlock.latest_block_time.slice(0, 19)}Z`) / 1000;
    return newestBlock.time - blockTime >= STALL_SECONDS;
  } catch (error) {
    // eslint-disable-next-line no-console
    console.log('Error fetching the last block of THORChain =>', error);
    return null; // it is not a reason to lose information about pauses
  }
}

async function fetchThornode<T>(path: string): Promise<{ data: T, block: SeenBlock | null }> {
  const { _data, headers } = await $fetch.raw<T>(`${THORNODE_URL}/thorchain${path}`);
  const height = Number(headers.get('grpc-metadata-x-cosmos-block-height'));
  const time = Number(headers.get('x-server-time'));
  return { data: _data as T, block: height && time ? { height, time } : null };
}

export class ThorchainStatusError extends Error {
  /** isUnresponsive - no node has responded, so nothing can be done on THORChain */
  constructor(message: string, readonly isUnresponsive: boolean) {
    super(message);
  }
}

// a gateway without working nodes responds with 5xx or not at all. Other errors, like too many requests, are not a problem of THORChain
function hasResponded(result: PromiseSettledResult<unknown>) {
  return result.status === 'fulfilled' || (result.reason.status >= 400 && result.reason.status < 500);
}

export async function fetchThorchainStatus() {
  const responses = await Promise.allSettled([
    fetchThornode<Mimir>('/mimir'),
    fetchThornode<InboundAddress[]>('/inbound_addresses')
  ]);
  const [mimirResponse, inboundsResponse] = responses;
  if (mimirResponse.status === 'rejected' || inboundsResponse.status === 'rejected') {
    const message = responses.map(response => response.status === 'rejected' ? response.reason.message : '').filter(Boolean).join(', ');
    throw new ThorchainStatusError(message, navigator.onLine && !responses.some(hasResponded));
  }
  const mimir = mimirResponse.value;
  const inbounds = inboundsResponse.value;
  // any of the responses can come from a node which is behind the others
  const blocks = [mimir.block, inbounds.block].filter(block => !!block);
  const newestBlock = blocks.length
    ? { height: Math.max(...blocks.map(({ height }) => height)), time: Math.max(...blocks.map(({ time }) => time)) }
    : null;
  return {
    status: getThorchainStatus(mimir.data, inbounds.data, newestBlock?.height ?? Infinity),
    height: newestBlock?.height ?? null,
    // null when it is not known. The additional request is rarely needed, because mimir is usually a few blocks older
    isStalled: isMakingBlocks(mimir.block, inbounds.block) ? false : await isLastBlockOld(newestBlock)
  };
}
