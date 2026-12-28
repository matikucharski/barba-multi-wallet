function formatUsd(usd: number, locale: string, maximumFractionDigits = 2) {
  return usd.toLocaleString(locale, { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', minimumFractionDigits: 2, maximumFractionDigits });
}

export function formatUsdValue(value: number, locale: string) {
  return value < 0.01 ? `< ${formatUsd(0.01, locale)}` : `≈ ${formatUsd(value, locale)}`;
}

/** Cheap assets need more decimals: $0.04702 for DOGE, but $48,391.68 for BTC. */
export function formatUsdPrice(price: number, locale: string) {
  const SIGNIFICANT_DIGITS = 4;
  return formatUsd(price, locale, price < 1 ? SIGNIFICANT_DIGITS - 1 - Math.floor(Math.log10(price)) : 2);
}
