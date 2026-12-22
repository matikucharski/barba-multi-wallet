import { Protocol } from '@xchainjs/xchain-client';
import { THORChain } from '@xchainjs/xchain-thorchain';
import { ThorchainAMM } from '@xchainjs/xchain-thorchain-amm';
import type { InboundDetail } from '@xchainjs/xchain-thorchain-query';
import {
  type AnyAsset,
  type Asset,
  assetToString,
  AssetType,
  baseAmount,
  type Chain,
  CryptoAmount,
  type SecuredAsset,
  type TokenAsset
} from '@xchainjs/xchain-util';
import type { Wallet } from '@xchainjs/xchain-wallet';
import { thorchainQuery } from '~/api/thorchainMidgard';
import { isChainUTXOChain } from '~/util';
import { validateAddressForChain } from '~/util/walletUtils';

/**
 * Secured assets are L1 assets kept in THORChain vaults and represented 1:1 by regular tokens on the THORChain account,
 * so (unlike trade assets) they can be sent to any THORChain address.
 * xchainjs supports them in balances, transfers and swaps. Conversion from (SECURE+) and to (SECURE-) L1 is not there,
 * so it is implemented here.
 * https://dev.thorchain.org/concepts/secured-assets.html
 */

// THORChain keeps amounts of all assets with 8 decimals
const THORCHAIN_DECIMALS = 8;

interface ConversionParams<T extends AnyAsset> {
  amount: CryptoAmount<T>;
  /** THORChain address for a deposit, L1 address for a withdrawal */
  address: string;
}
export interface SecuredAssetQuote {
  allowed: boolean;
  errors: string[];
  memo: string;
  /** Vault address which the deposit has to be sent to */
  toAddress?: string;
  /** Approximate L1 network fee taken from the withdrawn amount */
  outboundFee?: CryptoAmount<SecuredAsset>;
}

export function getLayer1Asset(asset: AnyAsset) {
  return { ...asset, type: asset.symbol.includes('-') ? AssetType.TOKEN : AssetType.NATIVE } as Asset | TokenAsset;
}

export function getHaltedChainError({ chain, haltedChain }: InboundDetail) {
  return haltedChain ? `${chain} chain is currently halted on THORChain, try again later` : null;
}

async function getSecuredAssetHaltError(chain: Chain, operation: 'Deposit' | 'Withdraw') {
  const { thornode } = thorchainQuery.thorchainCache;
  const [mimir, lastBlocks] = await Promise.all([thornode.getMimir(), thornode.getLastBlock()]);
  const height = lastBlocks[0].thorchain;
  // the value is a block height which the halt starts from, 0 means there is no halt
  const isHalted = (key: string) => {
    const haltHeight = Number(mimir[key.toUpperCase()] ?? 0);
    return haltHeight > 0 && haltHeight <= height;
  };

  if (isHalted('HaltSecuredGlobal')) {
    return 'Secured assets are currently disabled on THORChain';
  }
  if (isHalted(`HaltSecured${operation}-${chain}`)) {
    return `${operation} of ${chain} secured assets is currently disabled on THORChain`;
  }
  return null;
}

// THORNode gives the outbound fee in the gas asset of the chain, but it is taken from the withdrawn asset
async function getOutboundFee(asset: SecuredAsset, inboundDetails: InboundDetail) {
  const fee = baseAmount(inboundDetails.outboundFee, THORCHAIN_DECIMALS);
  const pools = Object.values(await thorchainQuery.thorchainCache.getPools());
  const gasAsset = pools.find(pool => pool.asset.chain === asset.chain && pool.asset.type === AssetType.NATIVE)?.asset;
  if (!gasAsset) {
    throw new Error(`Can not find gas asset of ${asset.chain} chain`);
  }
  return gasAsset.symbol === asset.symbol
    ? new CryptoAmount(fee, asset)
    : thorchainQuery.convert(new CryptoAmount(fee, gasAsset), asset);
}

function toQuote(errors: (string | null)[], details: Omit<SecuredAssetQuote, 'allowed' | 'errors'>): SecuredAssetQuote {
  const foundErrors = errors.filter(error => !!error);
  return { ...details, errors: foundErrors, allowed: foundErrors.length === 0 };
}

/** Checks if L1 asset can be converted to the secured asset. */
export async function estimateSecuredAssetDeposit({ amount, address }: ConversionParams<Asset | TokenAsset>): Promise<SecuredAssetQuote> {
  const { chain } = amount.asset;
  const [isAddressValid, inboundDetails, pool, haltError] = await Promise.all([
    validateAddressForChain(address, THORChain),
    thorchainQuery.getChainInboundDetails(chain),
    thorchainQuery.thorchainCache.getPoolForAsset(amount.asset),
    getSecuredAssetHaltError(chain, 'Deposit')
  ]);
  // vaults ignore transactions which do not exceed the dust threshold, such deposit would be lost
  const dustThreshold = baseAmount(inboundDetails.dustThreshold ?? 0, THORCHAIN_DECIMALS);

  return toQuote([
    // EVM chains need a call of the router contract instead of a transfer and native THORChain assets can not be deposited
    isChainUTXOChain(chain) ? null : `Deposit from ${chain} chain is not supported`,
    isAddressValid ? null : 'Invalid THORChain address',
    getHaltedChainError(inboundDetails),
    haltError,
    pool.isAvailable() ? null : `Pool of ${assetToString(amount.asset)} is not available`,
    amount.baseAmount.lte(dustThreshold) ? `Amount has to be higher than ${new CryptoAmount(dustThreshold, amount.asset).assetAmountFixedString()} ${amount.asset.ticker}` : null
  ], { memo: `SECURE+:${address}`, toAddress: inboundDetails.address });
}

/** Sends L1 asset to THORChain vault. The secured asset is credited to the given THORChain address. */
export async function depositToSecuredAsset(wallet: Wallet, params: ConversionParams<Asset | TokenAsset>) {
  const { asset, baseAmount: amount } = params.amount;
  // vault addresses change, so they have to be fetched right before the deposit
  const quote = await estimateSecuredAssetDeposit(params);
  if (!quote.allowed) {
    throw new Error(quote.errors.join(', '));
  }

  const feeRates = await wallet.getFeeRates(asset.chain, Protocol.THORCHAIN);
  const hash = await wallet.transfer({
    asset: asset as Asset,
    amount,
    recipient: quote.toAddress,
    memo: quote.memo,
    feeRate: feeRates.fast
  });
  return { hash, url: await wallet.getExplorerTxUrl(asset.chain, hash) };
}

/** Checks if the secured asset can be converted back to L1 asset. */
export async function estimateSecuredAssetWithdraw({ amount, address }: ConversionParams<SecuredAsset>): Promise<SecuredAssetQuote> {
  const { asset } = amount;
  const l1Address = (address ?? '').trim().replace(/^bitcoincash:/i, ''); // colon separates parts of the memo
  const [inboundDetails, haltError, addressErrors] = await Promise.all([
    thorchainQuery.getChainInboundDetails(asset.chain),
    getSecuredAssetHaltError(asset.chain, 'Withdraw'),
    // validates addresses of all chains, also these which are not integrated with the wallet
    new ThorchainAMM(thorchainQuery).validateSwap({
      fromAsset: asset,
      amount,
      destinationAsset: getLayer1Asset(asset),
      destinationAddress: l1Address
    })
  ]);
  const outboundFee = await getOutboundFee(asset, inboundDetails);

  return toQuote([
    l1Address ? null : 'Destination address is required',
    ...addressErrors,
    getHaltedChainError(inboundDetails),
    haltError,
    amount.lte(outboundFee) ? `Amount is too low to pay the outbound fee (${outboundFee.assetAmountFixedString()} ${asset.ticker})` : null
  ], { memo: `SECURE-:${l1Address}`, outboundFee });
}

/** Burns the secured asset. THORChain sends L1 asset (minus outbound fee) to the given address. */
export async function withdrawFromSecuredAsset(wallet: Wallet, params: ConversionParams<SecuredAsset>) {
  const quote = await estimateSecuredAssetWithdraw(params);
  if (!quote.allowed) {
    throw new Error(quote.errors.join(', '));
  }

  const hash = await wallet.deposit({
    chain: THORChain,
    asset: params.amount.asset,
    amount: params.amount.baseAmount,
    memo: quote.memo
  });
  return { hash, url: await wallet.getExplorerTxUrl(THORChain, hash) };
}
