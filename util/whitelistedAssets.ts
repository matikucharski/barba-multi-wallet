import { assetFromStringEx } from '@xchainjs/xchain-util';
import { AssetRuneNative } from '~/util/thorClient';

export const whitelistedTradingAssets = [
  assetFromStringEx('BTC~BTC'),
  assetFromStringEx('ETH~ETH'),
  assetFromStringEx('LTC~LTC'),
  assetFromStringEx('BSC~BNB'),
  // assetFromStringEx('BNB/BNB'),
  assetFromStringEx('AVAX~AVAX'),
  assetFromStringEx('BCH~BCH'),
  assetFromStringEx('DOGE~DOGE'),
  assetFromStringEx('GAIA~ATOM')
];

export const whitelistedStableTradingAssets = [
  assetFromStringEx('AVAX~USDT-0X9702230A8EA53601F5CD2DC00FDBC13D4DF4A8C7'),
  assetFromStringEx('AVAX~USDC-0XB97EF9EF8734C71904D8002F8B6BC66DD9C48A6E'),
  assetFromStringEx('BSC~USDC-0X8AC76A51CC950D9822D68B83FE1AD97B32CD580D'),
  assetFromStringEx('BSC~USDT-0X55D398326F99059FF775485246999027B3197955'),
  assetFromStringEx('ETH~USDT-0XDAC17F958D2EE523A2206206994597C13D831EC7'),
  assetFromStringEx('ETH~USDC-0XA0B86991C6218B36C1D19D4A2E9EB0CE3606EB48'),
  assetFromStringEx('ETH~DAI-0X6B175474E89094C44DA98B954EEDEAC495271D0F'),
  assetFromStringEx('ETH~GUSD-0X056FD409E1D7A124BD7017459DFEA2F387B6D5CD'),
  assetFromStringEx('ETH~USDP-0X8E870D67F660D95D5BE530380D0EC0BD388289E1'),
  assetFromStringEx('ETH~LUSD-0X5F98805A4E8BE255A32880FDEC7F6728C6568BA0'),
  assetFromStringEx('AVAX.USDC-0XB97EF9EF8734C71904D8002F8B6BC66DD9C48A6E'),
  assetFromStringEx('BSC.USDC-0X8AC76A51CC950D9822D68B83FE1AD97B32CD580D'),
  assetFromStringEx('AVAX.USDT-0X9702230A8EA53601F5CD2DC00FDBC13D4DF4A8C7'),
  assetFromStringEx('BSC.USDT-0X55D398326F99059FF775485246999027B3197955')
];

export const whitelistedUTXOAssets = [
  assetFromStringEx('BTC.BTC'),
  assetFromStringEx('LTC.LTC'),
  assetFromStringEx('DOGE.DOGE'),
  assetFromStringEx('BCH.BCH'),
  assetFromStringEx('AVAX.AVAX'),
  assetFromStringEx('BSC.BNB'),
  assetFromStringEx('ETH.ETH')
];
export const otherAssets = [
  assetFromStringEx('AVAX~SOL-0XFE6B19286885A4F7F55ADAD09C3CD1F906D2478F'),
  assetFromStringEx('ETH~LINK-0X514910771AF9CA656AF840DFF83E8264ECF986CA'),
  assetFromStringEx('ETH~AAVE-0X7FC66500C84A76AD7E9C93437BFC5AC33E2DDAE9'),
  assetFromStringEx('ETH~DPI-0X1494CA1F11D487C2BBE4543E90080AEBA4BA3C2B'),
  assetFromStringEx('ETH~FOX-0XC770EEFAD204B5180DF6A14EE197D99D808EE52D'),
  assetFromStringEx('ETH~TGT-0X108A850856DB3F85D0269A2693D896B394C80325'),
  assetFromStringEx('ETH~THOR-0XA5F2211B9B8170F694421F2046281775E8468044'),
  assetFromStringEx('ETH~WBTC-0X2260FAC5E5542A773AA44FBCFEDF7C193BC2C599')
  // assetFromStringEx('ETH~WSTETH-0X7F39C581F595B53C5CB19BD0B3F8DA6C935E2CA0')
  // assetFromStringEx('ETH~XDEFI-0X72B886D09C117654AB7DA13A14D603001DE0B777')
  // assetFromStringEx('ETH/YFI-0X0BC529C00C6401AEF6D220BE8C6EA1667F6AD93E')
  // assetFromStringEx('BSC.USDC-0X8AC76A51CC950D9822D68B83FE1AD97B32CD580D')
];

export const utxoAssets = [AssetRuneNative, ...whitelistedUTXOAssets];
export const assetsForTrading = [AssetRuneNative, ...whitelistedStableTradingAssets, ...whitelistedTradingAssets, ...otherAssets];
export const allAssets = [...whitelistedUTXOAssets, ...whitelistedStableTradingAssets, ...whitelistedTradingAssets, ...otherAssets];