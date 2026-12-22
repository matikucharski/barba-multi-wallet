// Public THORChain mainnet endpoints (see https://dev.thorchain.org/concepts/connecting-to-thorchain.html).
// Nine Realms endpoints (*.ninerealms.com) were shut down, so Liquify gateway is used instead.
// All THORChain urls used by the app should be defined here.
const LIQUIFY_GATEWAY_URL = 'https://gateway.liquify.com/chain';

// THORNode REST api (thorchain specific data and cosmos sdk data)
export const THORNODE_URL = `${LIQUIFY_GATEWAY_URL}/thorchain_api`;
// Midgard api (pools, swap history, etc.)
export const MIDGARD_URL = `${LIQUIFY_GATEWAY_URL}/thorchain_midgard`;
// Tendermint RPC (balances, signing and broadcasting transactions)
export const THORCHAIN_RPC_URL = `${LIQUIFY_GATEWAY_URL}/thorchain_rpc`;
// Swap progress tracker
export const THORCHAIN_TRACKER_URL = 'https://track.thorchain.org';
// Block explorer
export const THORCHAIN_EXPLORER_URL = 'https://runescan.io';

export const API_RETRIES = 3;
