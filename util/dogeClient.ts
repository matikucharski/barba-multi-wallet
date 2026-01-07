import {
  Client as DOGEClient,
  defaultDogeParams,
  blockcypherDataProviders as DOGEBlockcypherDataProviders,
  BitgoProviders as DOGEBitgoProviders,
  DOGEChain, AssetDOGE, DOGE_DECIMAL
} from '@xchainjs/xchain-doge';
import { Network } from '@xchainjs/xchain-client';
import { BlockcypherProvider, BlockcypherNetwork } from '@xchainjs/xchain-utxo-providers';
// eslint-disable-next-line no-console
console.log('dogeClient init');

const config = useRuntimeConfig();
const mainnetBlockcypherProvider = new BlockcypherProvider('https://api.blockcypher.com/v1', DOGEChain, AssetDOGE, DOGE_DECIMAL, BlockcypherNetwork.DOGE, config.public.blockcypherApiKeyDoge);
const BlockcypherDataProviderWithApiKey = {
  // @ts-ignore
  [Network.Testnet]: undefined,
  [Network.Stagenet]: mainnetBlockcypherProvider,
  [Network.Mainnet]: mainnetBlockcypherProvider
};

export const dogeParams = { ...defaultDogeParams, network: Network.Mainnet, dataProviders: [DOGEBlockcypherDataProviders, BlockcypherDataProviderWithApiKey, DOGEBitgoProviders] };
export const dogeClient = new DOGEClient(dogeParams);