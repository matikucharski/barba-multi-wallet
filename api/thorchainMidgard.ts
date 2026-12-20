import {
  ThorchainCache,
  ThorchainQuery,
  Thornode,
  TransactionStage
} from '@xchainjs/xchain-thorchain-query';
import { Midgard, MidgardCache, MidgardQuery } from '@xchainjs/xchain-midgard-query';
import { Network } from '@xchainjs/xchain-client';
import { API_RETRIES, MIDGARD_URL, THORNODE_URL } from '~/api/thorchainEndpoints';

export const midgardCache = new MidgardCache(new Midgard(Network.Mainnet, { apiRetries: API_RETRIES, midgardBaseUrls: [MIDGARD_URL] }));
export const midgardQuery = new MidgardQuery(midgardCache);

export const thornode = new Thornode(Network.Mainnet, { apiRetries: API_RETRIES, thornodeBaseUrls: [THORNODE_URL] });

export const thorchainCache = new ThorchainCache(thornode, midgardQuery);

export const thorchainCheckTx = new TransactionStage(thorchainCache);

export const thorchainQuery = new ThorchainQuery(thorchainCache);