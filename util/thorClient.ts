import { Client as ThorClient } from '@xchainjs/xchain-thorchain';
import { Network } from '@xchainjs/xchain-client';
export { AssetRuneNative } from '@xchainjs/xchain-thorchain';
// eslint-disable-next-line no-console
console.log('thorClient init');
export const thorParams = { network: Network.Mainnet, chainIds: { [Network.Mainnet]: 'thorchain-1', [Network.Stagenet]: '', [Network.Testnet]: '' } };
export const thorClient = new ThorClient(thorParams);