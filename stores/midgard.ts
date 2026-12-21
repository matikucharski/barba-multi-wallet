import { defineStore } from 'pinia';
import { type AnyAsset, assetToString } from '@xchainjs/xchain-util';
import { midgardQuery } from '~/api/thorchainMidgard';

export const useMidgardStore = defineStore('midgard', {
  state: () => ({
    decimalsMap: { 'BSC.USDC-0X8AC76A51CC950D9822D68B83FE1AD97B32CD580D': 18, 'AVAX.USDC-0XB97EF9EF8734C71904D8002F8B6BC66DD9C48A6E': 6, 'ETH.GUSD-0X056FD409E1D7A124BD7017459DFEA2F387B6D5CD': 2, 'ETH.USDP-0X8E870D67F660D95D5BE530380D0EC0BD388289E1': 18, 'ETH.DAI-0X6B175474E89094C44DA98B954EEDEAC495271D0F': 18, 'ETH.USDT-0XDAC17F958D2EE523A2206206994597C13D831EC7': 6, 'ETH.USDC-0XA0B86991C6218B36C1D19D4A2E9EB0CE3606EB48': 6, 'ETH.LINK-0X514910771AF9CA656AF840DFF83E8264ECF986CA': 18, 'ETH.AAVE-0X7FC66500C84A76AD7E9C93437BFC5AC33E2DDAE9': 18, 'ETH.DPI-0X1494CA1F11D487C2BBE4543E90080AEBA4BA3C2B': 18, 'ETH.FOX-0XC770EEFAD204B5180DF6A14EE197D99D808EE52D': 18, 'ETH.HEGIC-0X584BC13C7D411C00C01A62E8019472DE68768430': 18, 'ETH.HOT-0X6C6EE5E31D828DE241282B9606C8E98EA48526E2': 18, 'ETH.KYL-0X67B6D479C7BB412C54E03DCA8E1BC6740CE6B99C': 18, 'ETH.LUSD-0X5F98805A4E8BE255A32880FDEC7F6728C6568BA0': 18, 'ETH.RAZE-0X5EAA69B29F99C84FE5DE8200340B4E9B4AB38EAC': 18, 'ETH.SNX-0XC011A73EE8576FB46F5E1C5751CA3B9FE0AF2A6F': 18, 'ETH.THOR-0XA5F2211B9B8170F694421F2046281775E8468044': 18, 'ETH.TGT-0X108A850856DB3F85D0269A2693D896B394C80325': 18, 'ETH.UOS-0XD13C7342E1EF687C5AD21B27C2B65D772CAB5C8C': 4, 'ETH.WBTC-0X2260FAC5E5542A773AA44FBCFEDF7C193BC2C599': 8, 'ETH.XDEFI-0X72B886D09C117654AB7DA13A14D603001DE0B777': 18, 'ETH.XRUNE-0X69FA0FEE221AD11012BAB0FDB45D444D3D2CE71C': 18, 'ETH.YFI-0X0BC529C00C6401AEF6D220BE8C6EA1667F6AD93E': 18 } as Record<string, number>
  }),
  actions: {
    async getDecimalForAsset(asset: AnyAsset) {
      const assetString = assetToString(asset);
      const cachedValue = this.$state.decimalsMap[assetString];
      if (cachedValue) {
        return cachedValue;
      } else {
        const decimal = await midgardQuery.getDecimalForAsset(asset);
        this.$patch((state) => {
          state.decimalsMap[assetString] = decimal;
        });
        return decimal;
      }
    }
  },
  getters: {
    // use it when it is safe to return invalid info about decimals (only for displaying in transactions list)
    getDecimalForAssetSync: (state) => {
      return (asset: AnyAsset) => {
        const assetString = assetToString(asset);
        const cachedValue = state.decimalsMap[assetString];
        return cachedValue || 8;
      };
    }
  },
  persist: {
    key: 'midgard-storage',
    storage: piniaPluginPersistedstate.localStorage()
  }
});