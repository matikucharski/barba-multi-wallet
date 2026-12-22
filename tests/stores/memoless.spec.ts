import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { createSwap, height, memolessCapture, quoteParams, recordedAt, registeredCapture, REGISTRATION_HASH } from '../helpers/memoless';
import { replayNetwork } from '../helpers/replayNetwork';
import { useMemolessStore } from '~/stores/memoless';
import { useWalletStore } from '~/stores/wallet';
import { quoteMemolessSwap } from '~/util/memolessSwap';

describe('memoless store', () => {
  let network: ReturnType<typeof replayNetwork>;
  let memolessStore: ReturnType<typeof useMemolessStore>;
  const saved = () => JSON.parse(localStorage.getItem('memoless-swaps')).swaps;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: recordedAt });
    network = replayNetwork({ capture: registeredCapture });
    memolessStore = useMemolessStore();
    memolessStore.$reset();
    useWalletStore().$patch({ thorAddress: memolessCapture.address });
  });
  afterEach(() => {
    vi.useRealTimers();
    useWalletStore().$reset();
    memolessStore.$reset();
    network.restore();
  });

  it('keeps the registered swap in localStorage', async () => {
    memolessStore.addSwap(REGISTRATION_HASH, await quoteMemolessSwap(quoteParams));
    await nextTick();

    expect(saved()).toEqual([expect.objectContaining({
      registrationHash: REGISTRATION_HASH, ownerAddress: memolessCapture.address, status: 'registering', amount: '1000000000', fromAsset: 'AVAX.AVAX', toAsset: 'ETH.ETH'
    })]);
  });

  it('continues a saved swap', async () => {
    memolessStore.$patch({ swaps: [createSwap({ status: 'registering', reference: undefined })] });

    await memolessStore.refreshSwap(memolessStore.swaps[0]);
    await memolessStore.getDeposit(memolessStore.swaps[0]);

    expect(memolessStore.swaps[0]).toMatchObject({ status: 'waiting', reference: '20002', expiresAtHeight: height + 3590 });
  });

  it('does not save the address and the amount of the deposit', async () => {
    memolessStore.$patch({ swaps: [createSwap()] });
    const deposit = await memolessStore.getDeposit(memolessStore.swaps[0]);
    await nextTick();

    expect(JSON.stringify(saved())).not.toContain(deposit.address);
    expect(JSON.stringify(saved())).not.toContain(deposit.amount.toString());
  });

  it('does not ask about finished swaps', async () => {
    memolessStore.$patch({ swaps: [createSwap({ status: 'expired' })] });

    await memolessStore.refreshSwap(memolessStore.swaps[0]);

    expect(network.calls).toEqual([]);
  });

  it('shows swaps of the current wallet only', () => {
    memolessStore.$patch({ swaps: [createSwap(), createSwap({ ownerAddress: 'thor1other', registrationHash: 'other' })] });

    expect(memolessStore.walletSwaps.map(swap => swap.registrationHash)).toEqual([REGISTRATION_HASH]);
  });

  it('is cleared together with the forgotten wallet', async () => {
    memolessStore.$patch({ swaps: [createSwap()] });

    useWalletStore().forgetWallet();
    await nextTick();

    expect(memolessStore.swaps).toEqual([]);
    expect(saved()).toEqual([]);
  });
});
