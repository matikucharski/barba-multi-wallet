import { defineStore } from 'pinia';
import type { AnyAsset, Asset, SecuredAsset, TokenAsset, TradeAsset } from '@xchainjs/xchain-util';

export const useTransferStore = defineStore('transfer', {
  state: () => ({
    inputAsset: null as TradeAsset | SecuredAsset,
    inputSendAsset: null as AnyAsset,
    inputDepositAsset: null as Asset | TokenAsset,
    inProgress: false,
    amount: 0,
    txId: ''
  })
});