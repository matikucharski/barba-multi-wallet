import type { AnyAsset } from '@xchainjs/xchain-util';
import { formatDepositAmount, type MemolessDeposit } from '~/util/memolessSwap';

/**
 * Links which fill in a transfer in another wallet. They are shown as QR codes, so nobody has to type an amount
 * in which every digit matters. Wallets differ in what they understand, so the address alone stays the default.
 */
type Transfer = Pick<MemolessDeposit, 'address' | 'amount'>;

// BIP21 and formats made after it: ZIP 321, Solana Pay. XRP and TRX have no link which is common to most wallets
const paymentSchemes = {
  BTC: 'bitcoin',
  LTC: 'litecoin',
  BCH: 'bitcoincash',
  DOGE: 'dogecoin',
  ZEC: 'zcash',
  SOL: 'solana'
} as Record<string, string>;

const evmChainIds = {
  ETH: 1,
  BASE: 8453,
  BSC: 56,
  AVAX: 43114
} as Record<string, number>;

const WEI_PER_UNIT = 10n ** 10n; // THORChain keeps 8 decimals, EVM coins have 18
// MetaMask changes longer numbers to the exponential notation and then can not read them
const METAMASK_VALUE_LIMIT = 10n ** 21n;

export function getPaymentLink(asset: AnyAsset, { address, amount }: Transfer): string | null {
  // Only Ethereum of all EVM chains: some wallets (Cake) ignore the chain id, so they would send ETH instead of AVAX
  if (asset.chain === 'ETH') {
    return `ethereum:${address}@${evmChainIds.ETH}?value=${amount * WEI_PER_UNIT}`;
  }
  const scheme = paymentSchemes[asset.chain];
  return scheme ? `${scheme}:${address.replace(/^bitcoincash:/i, '')}?amount=${formatDepositAmount(asset, amount).text}` : null;
}

/**
 * The scanner of MetaMask reads only the address from standard `ethereum:` links, but it understands its own ones.
 * They work only in the mobile app: the browser extension does not support them.
 * https://docs.metamask.io/metamask-connect/evm/guides/metamask-exclusive/use-deeplinks/
 */
export function getMetaMaskLink({ chain }: AnyAsset, { address, amount }: Transfer): string | null {
  const chainId = evmChainIds[chain];
  const value = amount * WEI_PER_UNIT;
  return chainId && value < METAMASK_VALUE_LIMIT ? `https://link.metamask.io/send/${address}@${chainId}?value=${value}` : null;
}
