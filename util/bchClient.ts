import {
  Client as BCHClient,
  defaultBchParams,
  HaskoinDataProviders as BCHHaskoinDataProviders,
  BitgoProviders as BCHBitgoProviders,
  BCHChain, AssetBCH, BCH_DECIMAL
} from '@xchainjs/xchain-bitcoincash';
import { Network } from '@xchainjs/xchain-client';
import { HaskoinProvider, HaskoinNetwork } from '@xchainjs/xchain-utxo-providers';
// eslint-disable-next-line no-console
console.log('bchClient init');

const mainnetHaskoinProvider = new HaskoinProvider('https://api.haskoin.com', BCHChain, AssetBCH, BCH_DECIMAL, HaskoinNetwork.BCH);

const HaskoinDefaultDataProviders = {
  // @ts-ignore
  [Network.Testnet]: undefined,
  [Network.Stagenet]: mainnetHaskoinProvider,
  [Network.Mainnet]: mainnetHaskoinProvider
};

export const bchParams = { ...defaultBchParams, network: Network.Mainnet, dataProviders: [HaskoinDefaultDataProviders, BCHHaskoinDataProviders, BCHBitgoProviders] };
export const bchClient = new BCHClient(bchParams);