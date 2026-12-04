/**
 * Normalize Indian 10-digit phone number for wa.me links.
 */
export function sanitizeIndianPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length > 10) {
    return digits.slice(-10);
  }
  return digits;
}

/**
 * Build free WhatsApp Click-to-Chat URL for Baki Tagada reminder (English).
 */
export function buildTagadaLink({ phone, customerName, amount, shopName, upiId }) {
  const cleanPhone = sanitizeIndianPhone(phone);
  const amtText = Number(amount || 0).toFixed(0);
  const upiLine = upiId ? `\nUPI ID: ${upiId}` : '';

  const message = `Namaskar ${customerName},\nReminder from ${shopName || 'Gramin Dokan'}: Your pending baki balance is Rs.${amtText}. Kindly clear it at your convenience.${upiLine}\nThank you!`;

  return `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Build free WhatsApp Click-to-Chat URL for sharing a completed bill (English).
 */
export function buildBillShareLink({ phone, shopName, bill, items = [], upiId }) {
  const cleanPhone = sanitizeIndianPhone(phone);
  const lines = items
    .map(
      (it) =>
        `• ${it.product_name} (${Number(it.qty)} x Rs.${Number(it.unit_price)}) = Rs.${Number(
          it.subtotal
        ).toFixed(2)}`
    )
    .join('\n');

  const paymentSummary = `Total: Rs.${Number(bill.total_amount).toFixed(2)}\nCash: Rs.${Number(
    bill.cash_paid
  ).toFixed(2)} | UPI: Rs.${Number(bill.upi_paid).toFixed(2)} | Baki: Rs.${Number(
    bill.baki_amount
  ).toFixed(2)}`;

  const upiPart = Number(bill.baki_amount) > 0 && upiId ? `\nUPI: ${upiId}` : '';

  const message = `*${shopName || 'Gramin Dokan'} - Bill Receipt*\n${lines}\n----------------\n${paymentSummary}${upiPart}\nThank you!`;

  const prefix = cleanPhone.length === 10 ? `91${cleanPhone}` : '';
  return `https://wa.me/${prefix}?text=${encodeURIComponent(message)}`;
}
