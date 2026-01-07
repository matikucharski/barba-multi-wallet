import {
  Client as LTCClient,
  defaultLtcParams,
  BlockcypherDataProviders as LTCBlockcypherDataProviders,
  BitgoProviders as LTCBitgoProviders,
  LTCChain, AssetLTC, LTC_DECIMAL
} from '@xchainjs/xchain-litecoin';
import { Network } from '@xchainjs/xchain-client';
import { BlockcypherProvider, BlockcypherNetwork } from '@xchainjs/xchain-utxo-providers';
// eslint-disable-next-line no-console
console.log('ltcClient init');

const config = useRuntimeConfig();
const mainnetBlockcypherProvider = new BlockcypherProvider('https://api.blockcypher.com/v1', LTCChain, AssetLTC, LTC_DECIMAL, BlockcypherNetwork.LTC, config.public.blockcypherApiKey);
const BlockcypherDataProviderWithApiKey = {
  // @ts-ignore
  [Network.Testnet]: undefined,
  [Network.Stagenet]: mainnetBlockcypherProvider,
  [Network.Mainnet]: mainnetBlockcypherProvider
};

export const ltcParams = { ...defaultLtcParams, network: Network.Mainnet, dataProviders: [LTCBlockcypherDataProviders, BlockcypherDataProviderWithApiKey, LTCBitgoProviders] };
export const ltcClient = new LTCClient(ltcParams);