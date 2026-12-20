import {
  Client as BTCClient,
  BlockcypherDataProviders as BTCBlockcypherDataProviders,
  HaskoinDataProviders as BTCHaskoinDataProviders,
  BitgoProviders as BTCBitgoProviders,
  defaultBTCParams,
  AssetBTC, BTC_DECIMAL, BTCChain
} from '@xchainjs/xchain-bitcoin';
import { Network } from '@xchainjs/xchain-client';
import { BlockcypherProvider, BlockcypherNetwork } from '@xchainjs/xchain-utxo-providers';
// eslint-disable-next-line no-console
console.log('btcClient init');
const config = useRuntimeConfig();

const mainnetBlockcypherProvider = new BlockcypherProvider('https://api.blockcypher.com/v1', BTCChain, AssetBTC, BTC_DECIMAL, BlockcypherNetwork.BTC, config.public.blockcypherApiKey);
const BlockcypherDataProviderWithApiKey = {
  // @ts-ignore
  [Network.Testnet]: undefined,
  [Network.Stagenet]: mainnetBlockcypherProvider,
  [Network.Mainnet]: mainnetBlockcypherProvider
};

export const btcParams = { ...defaultBTCParams, network: Network.Mainnet, dataProviders: [BTCHaskoinDataProviders, BTCBlockcypherDataProviders, BlockcypherDataProviderWithApiKey, BTCBitgoProviders] };
export const btcClient = new BTCClient(btcParams);