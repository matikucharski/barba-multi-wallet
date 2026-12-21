import { defineStore } from 'pinia';
import type { AnyAsset } from '@xchainjs/xchain-util';

export const useSwapStore = defineStore('swap', {
  state: () => ({
    swapInputAsset: null as AnyAsset,
    isSwapInProgress: false,
    expectedAmount: 0,
    txId: '',
    outputAsset: null as AnyAsset,
    inputAmount: 0
  })
});