import { BTCChain } from '@xchainjs/xchain-bitcoin';
import { BCHChain } from '@xchainjs/xchain-bitcoincash';
import { THORChain } from '@xchainjs/xchain-thorchain';
import { LTCChain } from '@xchainjs/xchain-litecoin';
import { DOGEChain } from '@xchainjs/xchain-doge';

import type {
  Asset,
  AnyAsset,
  BaseAmount,
  Chain
} from '@xchainjs/xchain-util';
import type { Client as UTXOClient } from '@xchainjs/xchain-utxo';
import type { Client as ThorClient } from '@xchainjs/xchain-thorchain';
import type { FeeRates, FeesWithRates, XChainClient } from '@xchainjs/xchain-client';
import { Wallet } from '@xchainjs/xchain-wallet';
import { getChainForAsset, isChainUTXOChain } from '~/util/index';
import { THORNODE_URL } from '~/api/thorchainEndpoints';
import type { RawTradeAsset } from '~/types';

export const ALL_INTEGRATED_CHAINS = ['THOR', 'BTC', 'BCH', 'LTC', 'DOGE'];

export async function getClientForChain(chain: Chain): Promise<ThorClient | UTXOClient> {
  if (chain === THORChain) {
    const { thorClient } = await import('./thorClient');
    return thorClient;
  }
  if (chain === BTCChain) {
    const { btcClient } = await import('./btcClient');
    return btcClient;
  }
  if (chain === BCHChain) {
    const { bchClient } = await import('./bchClient');
    return bchClient;
  }
  if (chain === LTCChain) {
    const { ltcClient } = await import('./ltcClient');
    return ltcClient;
  }
  if (chain === DOGEChain) {
    const { dogeClient } = await import('./dogeClient');
    return dogeClient;
  }
  throw new Error(`Unsupported chain ${chain}`);
}

export async function getTransferFeesForChain(chain: Chain) {
  const client = await getClientForChain(chain);
  return client.getFees();
}
export async function getFeesRatesForChain(chain: Chain): Promise<FeeRates> {
  if (!isChainUTXOChain(chain)) { // return empty object for not utxo chain
    return null;
  }
  const client = await getClientForChain(chain) as UTXOClient;
  return client.getFeeRates();
}
export async function getFeesWithRatesForChain(chain: Chain, sender?: string, memo?: string): Promise<FeesWithRates> {
  if (!isChainUTXOChain(chain)) { // return empty object for not utxo chain
    return null;
  }
  const client = await getClientForChain(chain) as UTXOClient;
  // console.log(client instanceof UTXOClient); // check chain like this?
  return client.getFeesWithRates({ memo, sender });
}
export function getFeesWithRatesForAsset(asset: AnyAsset, sender?: string, memo?: string) {
  return getFeesWithRatesForChain(getChainForAsset(asset), sender, memo);
}

export function getTransferFeesForAsset(asset: AnyAsset) {
  return getTransferFeesForChain(getChainForAsset(asset));
}

export function getFeeRatesForAsset(asset: AnyAsset) {
  return getFeesRatesForChain(getChainForAsset(asset));
}

export async function validateAddressForChain(address: string, chain: Chain) {
  const client = await getClientForChain(chain);
  return client.validateAddress(address);
}

export function validateAddressForAsset(address: string, asset: AnyAsset) {
  return validateAddressForChain(address, getChainForAsset(asset));
}

export async function transfer(seed: string, inputAsset: AnyAsset, destinationAddress: string, memo: string, amount: BaseAmount, feeRate?: number) {
  const client = await getClientForChain(getChainForAsset(inputAsset));
  client.setPhrase(seed);
  try {
    return await client.transfer({
      walletIndex: 0,
      asset: inputAsset as AnyAsset & Asset,
      memo,
      recipient: destinationAddress,
      amount,
      feeRate
    });
  } finally {
    client.purgeClient();
  }
}

export async function getExplorerTxUrlForAsset(asset: AnyAsset, tx: string) {
  const client = await getClientForChain(getChainForAsset(asset));
  return client.getExplorerTxUrl(tx);
}

export async function txDetails(asset: AnyAsset, txHash: string) {
  const client = await getClientForChain(getChainForAsset(asset));
  return client.getTransactionData(txHash);
}

export async function getWalletWithSeed(seed: string, chainsToShow: Chain[]) {
  const clientsMap = {} as Record<Chain, XChainClient>;

  for (const chain of chainsToShow) {
    const c = await getClientForChain(chain);
    c.setPhrase(seed, 0);
    clientsMap[chain] = c;
  }
  return new Wallet(clientsMap);
}

export async function getTradingAssetsBalance(address: string): Promise<RawTradeAsset[]> {
  if (!address || address.length === 0) {
    return [];
  }
  return (await $fetch(`${THORNODE_URL}/thorchain/trade/account/${address}`)) || [];
}