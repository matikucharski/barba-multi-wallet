/**
 * Finds the address in a scanned QR code. Wallets often show a payment link instead of the address alone,
 * e.g. `bitcoin:bc1q…?amount=0.1` (BIP21) or `ethereum:0x…@1` (EIP-681).
 *
 * Text which is not understood is returned without changes: the address check then refuses it, which is safer
 * than guessing an address.
 */
export function getAddressFromQrCode(text: string): string {
  const content = text.trim();
  const [, scheme, target, action, query] = content.match(/^([a-z][a-z\d.+-]*):(?:pay-)?([a-z\d]+)(?:@\w+)?(?:\/(\w+))?(?:\?(.*))?$/i) ?? [];
  const params = new URLSearchParams(query);

  if (action) {
    // the link starts with the address of the token contract, coins sent there would be lost
    return (action === 'transfer' && params.get('address')) || content;
  }
  if (params.has('dt')) {
    return content; // shared XRP address of an exchange, without its tag the coins would not reach the user
  }
  const address = target ?? content;
  // codes with capital letters only are smaller, but THORChain returns these addresses in small letters
  const isUpperCase = address === address.toUpperCase() && (scheme?.toLowerCase() === 'bitcoincash' || /^(bc1|ltc1|thor1)/i.test(address));
  return isUpperCase ? address.toLowerCase() : address;
}
