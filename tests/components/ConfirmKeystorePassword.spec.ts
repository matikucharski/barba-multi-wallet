import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { decryptFromKeystore } from '@xchainjs/xchain-crypto';
import { defineComponent, h, ref } from 'vue';
import { UApp } from '#components';
import ConfirmKeystorePassword from '~/components/modals/ConfirmKeystorePassword.vue';

vi.mock('@xchainjs/xchain-crypto', async importOriginal => ({ ...await importOriginal<object>(), decryptFromKeystore: vi.fn() }));

describe('password dialog', () => {
  let wrapper: VueWrapper;
  const isLoading = ref(false);
  const onConfirm = vi.fn();

  async function pressEnter() {
    document.querySelector('input[type=password]').dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    await flushPromises();
  }

  async function open() {
    isLoading.value = false;
    onConfirm.mockReset();
    // the same way as in all forms: isLoading stays true until the transaction is sent
    wrapper = await mountSuspended(defineComponent({
      render: () => h(UApp, null, {
        default: () => h(ConfirmKeystorePassword, {
          'isOpen': true,
          'isLoading': isLoading.value,
          'onUpdate:isLoading': (value: boolean) => { isLoading.value = value; },
          onConfirm
        })
      })
    }));
    await vi.waitFor(() => expect(document.querySelector('input[type=password]')).not.toBeNull());
  }
  afterEach(() => wrapper.unmount());

  it('confirms once, although Enter is pressed again while the transaction is being sent', async () => {
    vi.mocked(decryptFromKeystore).mockResolvedValue('seed');
    await open();

    await pressEnter();
    await pressEnter();

    expect(onConfirm.mock.calls).toEqual([['seed']]);
  });

  it('can be used again after a wrong password', async () => {
    vi.mocked(decryptFromKeystore).mockRejectedValueOnce(new Error('Invalid password')).mockResolvedValue('seed');
    await open();

    await pressEnter();
    expect(onConfirm).not.toHaveBeenCalled();
    await pressEnter();

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
