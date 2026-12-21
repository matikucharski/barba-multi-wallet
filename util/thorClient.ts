import { Client as ThorClient } from '@xchainjs/xchain-thorchain';
import { Network } from '@xchainjs/xchain-client';
import { THORCHAIN_RPC_URL } from '~/api/thorchainEndpoints';

export { AssetRuneNative } from '@xchainjs/xchain-thorchain';
// eslint-disable-next-line no-console
console.log('thorClient init');
export const thorParams = {
  network: Network.Mainnet,
  chainIds: { [Network.Mainnet]: 'thorchain-1', [Network.Stagenet]: '', [Network.Testnet]: '' },
  clientUrls: { [Network.Mainnet]: [THORCHAIN_RPC_URL], [Network.Stagenet]: [] as string[], [Network.Testnet]: [] as string[] }
};
export const thorClient = new ThorClient(thorParams);