import type { Keystore } from '@xchainjs/xchain-crypto';

export function readKeystoreFile(file: File): Promise<Keystore> {
  let fileContent;
  const reader = new FileReader();

  return new Promise((resolve, reject) => {
    reader.readAsText(file, 'UTF-8');
    reader.onload = function (evt) {
      fileContent = evt?.target?.result as string;
      if (!fileContent) {
        reject(new Error('There is error reading the file'));
      }

      try {
        const keystore = JSON.parse(fileContent);
        resolve(keystore);
      } catch (err) {
        reject(err);
      }
    };

    reader.onerror = function (evt) {
      reject(evt);
    };
  });
}

export function checkIfCopyToClipboardAvailable() {
  return navigator && navigator.clipboard && navigator.clipboard.writeText;
}
export const copyToClipboard = (str: string) => {
  if (checkIfCopyToClipboardAvailable()) {
    return navigator.clipboard.writeText(str);
  }
};

export function saveBlob(blob: Blob, fileName: string) {
  const a = document.createElement('a');
  document.body.appendChild(a);
  // @ts-ignore
  a.style = 'display: none;';

  const url = window.URL.createObjectURL(blob);
  a.href = url;
  a.download = fileName;
  a.click();
  window.URL.revokeObjectURL(url);
}

export const coinLogoMap = {
  BTC: '/coin_logos/btc.svg',
  ETH: '/coin_logos/eth.svg',
  BCH: '/coin_logos/bch.svg',
  LTC: '/coin_logos/ltc.svg',
  // BNB: '/img/asset-bnb.30ddcde6.svg',
  // DOGE: '/img/dogecoin.b8d7759b.png',
  RUNE: '/coin_logos/rune.svg',
  THOR: '/coin_logos/rune.svg',
  USDT: '/coin_logos/usdt.svg',
  USDC: '/coin_logos/usdc.svg',
  USDP: '/coin_logos/usdp.svg',
  GUSD: '/coin_logos/gusd.svg',
  AVAX: '/coin_logos/avax.svg',
  BSC: '/coin_logos/bsc.svg',
  BNB: '/coin_logos/bsc.svg',
  DOGE: '/coin_logos/doge.svg',
  ATOM: '/coin_logos/atom.svg',
  GAIA: '/coin_logos/atom.svg',
  SOL: '/coin_logos/sol.svg',
  XRP: '/coin_logos/xrp.svg',
  TRX: '/coin_logos/trx.svg',
  TRON: '/coin_logos/trx.svg',
  ZEC: '/coin_logos/zec.svg',
  XMR: '/coin_logos/xmr.svg',
  DAI: '/coin_logos/dai.svg',
  UST: 'https://raw.githubusercontent.com/terra-money/assets/ec91a356d95aff7c6f48657230cb15b6a76cdaad/icon/svg/Terra/UST.svg',
  BTCB: 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/binance/assets/BTCB-1DE/logo.png',
  WBTC: 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/assets/0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599/logo.png',
  AVA: 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/binance/assets/AVA-645/logo.png',
  AAVE: 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/assets/0x7Fc66500c84A76Ad7e9c93437bFc5Ac33E2DDaE9/logo.png',
  TWT: 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/binance/assets/TWT-8C2/logo.png',
  // THOR: 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/assets/0xa5f2211B9b8170F694421f2046281775E8468044/logo.png',
  XRUNE: 'https://s2.coinmarketcap.com/static/img/coins/64x64/10260.png',
  LINK: '/coin_logos/link.svg',
  FOX: 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/assets/0xc770EEfAd204B5180dF6a14Ee197D99d808ee52d/logo.png',
  SNX: 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/assets/0xC011a73ee8576Fb46F5E1c5751cA3B9Fe0af2a6F/logo.png',
  UOS: 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/assets/0xD13c7342e1ef687C5ad21b27c2b65D772cAb5C8c/logo.png',
  XDEFI: 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/assets/0x72B886d09C117654aB7dA13A14d603001dE0B777/logo.png',
  YFI: 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/assets/0x0bc529c00C6401aEF6D220BE8C6Ea1667F6Ad93e/logo.png'
} as Record<string, string>;

export function secondsToHms(seconds: number) {
  seconds = Number(seconds);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds % 3600 / 60);
  const s = Math.floor(seconds % 3600 % 60);

  const hDisplay = h > 0 ? h + (h === 1 ? ' hour ' : ' hours ') : '';
  const mDisplay = m > 0 ? m + (m === 1 ? ' minute ' : ' minutes ') : '';
  const sDisplay = s > 0 ? s + (s === 1 ? ' second' : ' seconds') : '';
  return hDisplay + mDisplay + sDisplay;
}