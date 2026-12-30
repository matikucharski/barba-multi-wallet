import { ThorchainAMM } from '@xchainjs/xchain-thorchain-amm';
import type { QuoteSwapParams, ThorchainQuery } from '@xchainjs/xchain-thorchain-query';
import type { Wallet } from '@xchainjs/xchain-wallet';

/**
 * Sends a swap with the memo of the quote which the user has accepted.
 * ThorchainAMM makes a new quote right before sending. Its price limit is counted from the price of that moment,
 * so after a drop of the price the swap could pay out less than the lowest amount shown to the user.
 */
export class QuotedSwapAMM extends ThorchainAMM {
  constructor(thorchainQuery: ThorchainQuery, wallet: Wallet, private readonly quotedMemo: string) {
    super(thorchainQuery, wallet);
  }

  /** Used by doSwap. The rest of the new quote is needed: the vault can change and trading can be halted in the meantime */
  override async estimateSwap(params: QuoteSwapParams) {
    return { ...await super.estimateSwap(params), memo: this.quotedMemo };
  }
}
