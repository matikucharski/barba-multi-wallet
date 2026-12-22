import type { AnyAsset, AssetAmount, BaseAmount, Chain, CryptoAmount, type AssetType } from '@xchainjs/xchain-util';

export type Balance = {
  asset: AnyAsset;
  amount: BaseAmount;
};
export type ParsedBalance = Omit<Balance, 'amount'> & { assetString: string, assetStringShort: string, assetType: AssetType, amount: number, amountRaw: BaseAmount };

export interface InputEvent extends Event {
  target: HTMLInputElement;
}

export type Keystore = {
  crypto: {
    cipher: string;
    ciphertext: string;
    cipherparams: {
      iv: string;
    };
    kdf: string;
    kdfparams: {
      prf: string;
      dklen: number;
      salt: string;
      c: number;
    };
    mac: string;
  };
  id: string;
  version: number;
  meta: string;
};

export interface DetailedChain {
  chainFullName: string;
  chain: Chain;
}

export type ThorchainTransactionStatus = 'success' | 'pending';
export type ThorchainTransaction = {
  status: ThorchainTransactionStatus;
  inputAsset: string;
  outputAsset: string;
  date: Date;
  txHash: string;
  inputAmount: string;
  outputAmount?: string;
};

export type ThorchainTransactionParsed = {
  txId: string;
  status: WalletTransactionStatus;
  amountIn: string;
  amountOut?: string | null;
  assetIn: AnyAsset;
  assetOut: AnyAsset;
  createdAt: Date;
};

export type WalletTransactionStatus = 'pending' | 'reverted' | 'success';
export type WalletTransaction = {
  type: 'swap' | 'transfer';
  txId: string;
  status: WalletTransactionStatus;
  cryptoIn: string;
  cryptoOut: string;
  amountBaseIn: string;
  amountBaseOut?: string | null;
  estimatedSwapDuration: number;
  createdAt: Date;
};

export type WalletTransactionParsed = {
  type: 'swap' | 'transfer';
  txId: string;
  status: WalletTransactionStatus;
  amountIn: string;
  amountOut?: string | null;
  assetIn: AnyAsset;
  assetOut: AnyAsset;
  estimatedSwapDuration: number;
  createdAt: Date;
};

export type RawTradeAsset = {
  asset: string;
  units: string;
  owner: string;
  last_add_height: number;
  last_withdraw_height: number;
};

/**
 * registering - the memo was sent to THORChain, reference is not known yet
 * waiting - reference is known, the user can send the deposit
 * swapping - THORChain has received the deposit
 * failed - THORChain does not know the registration
 */
export type MemolessSwapStatus = 'registering' | 'waiting' | 'swapping' | 'done' | 'refunded' | 'expired' | 'failed';
/** It is kept in localStorage, so amounts (integers with 8 decimals) are strings. */
export type MemolessSwap = {
  registrationHash: string;
  /** THORChain address of the wallet which made the registration */
  ownerAddress: string;
  createdAt: number;
  status: MemolessSwapStatus;
  fromAsset: string;
  toAsset: string;
  /** Amount without the reference */
  amount: string;
  expectedOutput: string;
  minOutput: string;
  destinationAddress: string;
  refundAddress: string;
  memo: string;
  reference?: string;
  expiresAtHeight?: number;
  depositTxId?: string;
  depositAmount?: string;
  output?: string;
  isPartlyRefunded?: boolean;
};
