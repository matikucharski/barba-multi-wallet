import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { useNuxtApp } from '#imports';
import { UApp } from '#components';
import { replayNetwork, transactionsCapture as capture } from '../helpers/replayNetwork';
import TransactionsList from '~/components/TransactionsList.vue';
import { useTransactionsStore } from '~/stores/transactions';
import { useWalletStore } from '~/stores/wallet';

describe('list of transactions', () => {
  let network: ReturnType<typeof replayNetwork>;
  let wrapper: VueWrapper;

  const recorded = (phase: string) => capture.entries.find(entry => entry.phase === phase).body;
  const items = () => wrapper.findAll('[data-test=transaction]');
  const button = (label: string) => wrapper.findAll('button').find(element => element.text() === label);

  function t(key: string, params = {}): string {
    return useNuxtApp().$i18n.t(key, params);
  }

  async function mountList() {
    wrapper = await mountSuspended(defineComponent({ render: () => h(UApp, null, { default: () => h(TransactionsList) }) }));
  }
  /** Shows only the given actions */
  async function mountWith(actions: object[]) {
    network.override('/v2/actions', { actions, count: String(actions.length), meta: { nextPageToken: '1' } });
    await mountList();
    await expect.poll(() => useTransactionsStore().isLoading).toBe(false);
    await flushPromises();
  }

  beforeEach(() => {
    // USD prices of transactions older than 40 days come from another api
    vi.useFakeTimers({ now: new Date(capture.capturedAt), toFake: ['Date'] });
    network = replayNetwork({ capture });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    Element.prototype.scrollIntoView = vi.fn();
    useTransactionsStore().clear();
    useWalletStore().$patch({ thorAddress: capture.address });
  });
  afterEach(async () => {
    await flushPromises();
    wrapper.unmount();
    vi.restoreAllMocks();
    vi.useRealTimers();
    useTransactionsStore().clear();
    useWalletStore().$reset();
    network.restore();
  });

  it('loads transactions by itself', async () => {
    await mountList();

    await expect.poll(() => items().length).toBe(10);
    expect(wrapper.text()).toContain(t('transactionHistory.types.swap'));
  });

  it('shows sent and received coins with their USD value', async () => {
    const [{ height, date }] = recorded('first-page').actions;
    const runePrice = Number(capture.entries.find(({ url }) => url.endsWith(`network?height=${height}`)).body.rune_price_in_tor) / 1e8;
    const transfer = (from: string, to: string) => {
      const createSide = (address: string) => [{ address, coins: [{ asset: 'THOR.RUNE', amount: '150000000' }], txID: `HASH-${from}` }];
      return { type: 'send', status: 'success', date, height, in: createSide(from), out: createSide(to), metadata: {} };
    };
    await mountWith([transfer(capture.address, 'thor1other'), transfer('thor1other', capture.address)]);

    const [sent, received] = items();
    expect(sent.text()).toContain(t('transactionHistory.types.sent'));
    expect(sent.find('[data-test=amounts]').text()).toContain('−1.5 RUNE');
    await expect.poll(() => sent.find('[data-test=usd]').exists()).toBe(true);
    expect(sent.find('[data-test=usd]').text().replace(',', '.')).toContain((1.5 * runePrice).toFixed(2));
    expect(received.text()).toContain(t('transactionHistory.types.received'));
    expect(received.find('[data-test=amounts]').text()).toContain('+1.5 RUNE');
  });

  it('changes pages', async () => {
    await mountList();
    await expect.poll(() => items().length).toBe(10);
    const firstPage = wrapper.find('ul').text();
    expect(wrapper.find('[data-test=page]').text()).toBe(t('transactionHistory.page', { page: 1 }));
    expect(wrapper.find('[data-test=previous-page]').attributes('disabled')).toBeDefined();

    await wrapper.find('[data-test=next-page]').trigger('click');
    await expect.poll(() => wrapper.find('[data-test=page]').text()).toBe(t('transactionHistory.page', { page: 2 }));
    expect(wrapper.find('ul').text()).not.toBe(firstPage);

    await expect.poll(() => wrapper.find('[data-test=previous-page]').attributes('disabled')).toBeUndefined();
    await wrapper.find('[data-test=previous-page]').trigger('click');
    await expect.poll(() => wrapper.find('[data-test=page]').text()).toBe(t('transactionHistory.page', { page: 1 }));
    expect(wrapper.find('ul').text()).toBe(firstPage);
  });

  it('filters transactions', async () => {
    await mountList();
    await expect.poll(() => items().length).toBe(10);

    await button(t('transactionHistory.filters.transfers')).trigger('click');
    await expect.poll(() => items().length).toBe(10);

    expect(button(t('transactionHistory.filters.transfers')).attributes('aria-pressed')).toBe('true');
    const titles = [t('transactionHistory.types.sent'), t('transactionHistory.types.received')];
    expect(items().every(item => titles.some(title => item.text().startsWith(title)))).toBe(true);
  });

  it('shows details of a refunded swap', async () => {
    const [{ date, height }] = recorded('first-page').actions;
    const memo = '=:BTC~BTC:thor1wallet:123456';
    const reason = 'emit asset 123455 less than price limit 123456';
    const refund = {
      type: 'refund', status: 'pending', date, height,
      in: [{ address: capture.address, coins: [{ asset: 'THOR.RUNE', amount: '1000000000' }], txID: 'A20D30E7' }],
      out: [] as object[],
      metadata: { refund: { memo, reason, txType: 'swap' } }
    };
    await mountWith([refund]);

    expect(items()[0].find('[data-test=status]').text()).toBe(t('transactionHistory.statuses.refunded'));
    // everything came back, so there is no minus
    expect(items()[0].find('[data-test=amounts]').text()).toMatch(/^\d/);
    expect(items()[0].find('[data-test=details]').exists()).toBe(false);

    await items()[0].find('button').trigger('click');

    const details = items()[0].find('[data-test=details]');
    for (const text of [memo, reason, refund.in[0].txID, refund.height]) {
      expect(details.text()).toContain(text);
    }
    expect(details.find('a').attributes('href')).toBe(`https://runescan.io/tx/${refund.in[0].txID}`);
  });

  it('tells about no transactions, without pages', async () => {
    await mountWith([]);

    expect(wrapper.text()).toContain(t('transactionHistory.empty'));
    expect(wrapper.find('nav').exists()).toBe(false);
  });

  it('allows to try again after an error', async () => {
    network.override('/v2/actions', 'error', 400);
    await mountList();
    await expect.poll(() => wrapper.find('[data-test=transactions-error]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain(t('transactionHistory.empty'));

    network.override('/v2/actions', recorded('first-page'));
    await button(t('transactionHistory.retry')).trigger('click');

    await expect.poll(() => items().length).toBe(10);
    expect(wrapper.find('[data-test=transactions-error]').exists()).toBe(false);
  });
});
