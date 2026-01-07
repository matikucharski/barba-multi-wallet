import { MidgardApi, MidgardCache, MidgardQuery } from '@xchainjs/xchain-mayamidgard-query';
import { Network } from '@xchainjs/xchain-client';

const midgardApi = new MidgardApi(Network.Mainnet);
const midgardCache = new MidgardCache(midgardApi);
const midgardQuery = new MidgardQuery(midgardCache);

export { midgardQuery, midgardCache, midgardApi };