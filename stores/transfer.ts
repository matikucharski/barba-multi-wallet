import { defineStore } from 'pinia';
import type { Asset, TokenAsset, TradeAsset } from '@xchainjs/xchain-util';

export const useTransferStore = defineStore('transfer', {
  state: () => ({
    inputAsset: null as TradeAsset,
    inputDepositAsset: null as Asset | TokenAsset,
    inProgress: false,
    amount: 0,
    txId: ''
  })
});