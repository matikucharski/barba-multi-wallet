import {
  ThorchainCache,
  ThorchainQuery,
  Thornode,
  TransactionStage
} from '@xchainjs/xchain-thorchain-query';
import { Midgard, MidgardCache, MidgardQuery } from '@xchainjs/xchain-midgard-query';
import { Network } from '@xchainjs/xchain-client';

export const midgardCache = new MidgardCache(new Midgard(Network.Mainnet));
export const midgardQuery = new MidgardQuery(midgardCache);

export const thornode = new Thornode(Network.Mainnet);

export const thorchainCache = new ThorchainCache(thornode, midgardQuery);

export const thorchainCheckTx = new TransactionStage(thorchainCache);

export const thorchainQuery = new ThorchainQuery(thorchainCache);