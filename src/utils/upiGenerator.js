/**
 * Build standard NPCI UPI deep link for client-side dynamic QR generation (₹0 cost).
 * Format: upi://pay?pa=<UPI_ID>&pn=<SHOP_NAME>&am=<AMOUNT>&cu=INR&tn=<NOTE>
 */
export function buildUpiDeepLink({ upiId, shopName, amount, note = 'Gramin Dokan Bill' }) {
  if (!upiId || !upiId.trim()) return '';
  const cleanAmount = Number(amount || 0).toFixed(2);
  const params = new URLSearchParams({
    pa: upiId.trim(),
    pn: (shopName || 'Gramin Dokan').trim(),
    am: cleanAmount,
    cu: 'INR',
    tn: note.trim(),
  });
  return `upi://pay?${params.toString()}`;
}
