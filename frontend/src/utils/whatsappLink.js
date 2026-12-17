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
 * Build free WhatsApp Click-to-Chat URL for Baki / Credit reminder in en, bn, or banglish.
 */
export function buildTagadaLink({ phone, customerName, amount, shopName, upiId, lang = 'en' }) {
  const cleanPhone = sanitizeIndianPhone(phone);
  const rawAmt = Number(Number(amount || 0).toFixed(2));
  const amtText = Number.isInteger(rawAmt) ? rawAmt.toFixed(0) : String(rawAmt);
  const shop = shopName || 'Gramin Dokan';

  let message = '';
  if (lang === 'bn') {
    const upiLine = upiId ? `\nUPI আইডি: ${upiId}` : '';
    message = `নমস্কার ${customerName},\n${shop} থেকে বলছি। আপনার মোট বাকি ₹${amtText} বাকি আছে। সুবিধা মতো পরিশোধ করলে খুব ভালো হয়।${upiLine}\nধন্যবাদ!`;
  } else if (lang === 'banglish') {
    const upiLine = upiId ? `\nUPI ID: ${upiId}` : '';
    message = `Nomoskar ${customerName},\n${shop} theke bolchi. Apnar mot baki Rs.${amtText} baki ache. Subidha moto porishodh korle khub bhalo hoy.${upiLine}\nDhonnobad!`;
  } else {
    const upiLine = upiId ? `\nUPI ID: ${upiId}` : '';
    message = `Hello ${customerName},\nPayment reminder from ${shop}: Your pending credit balance is Rs.${amtText}. Kindly clear it at your convenience.${upiLine}\nThank you!`;
  }

  return `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Build free WhatsApp Click-to-Chat URL for sharing a completed bill in en, bn, or banglish.
 */
export function buildBillShareLink({ phone, shopName, bill, items = [], upiId, lang = 'en' }) {
  const cleanPhone = sanitizeIndianPhone(phone);
  const shop = shopName || 'Gramin Dokan';
  const lines = items
    .map(
      (it) =>
        `• ${it.product_name} (${Number(it.qty)} x Rs.${Number(it.unit_price)}) = Rs.${Number(
          it.subtotal
        ).toFixed(2)}`
    )
    .join('\n');

  const upiPart = Number(bill.baki_amount) > 0 && upiId ? `\nUPI: ${upiId}` : '';
  let message = '';

  if (lang === 'bn') {
    const paymentSummary = `মোট বিল: ₹${Number(bill.total_amount).toFixed(2)}\nনগদ: ₹${Number(
      bill.cash_paid
    ).toFixed(2)} | UPI: ₹${Number(bill.upi_paid).toFixed(2)} | বাকি: ₹${Number(
      bill.baki_amount
    ).toFixed(2)}`;
    message = `*${shop} — বিলের রসিদ*\n${lines}\n----------------\n${paymentSummary}${upiPart}\nধন্যবাদ!`;
  } else if (lang === 'banglish') {
    const paymentSummary = `Mot Bill: Rs.${Number(bill.total_amount).toFixed(2)}\nNagad: Rs.${Number(
      bill.cash_paid
    ).toFixed(2)} | UPI: Rs.${Number(bill.upi_paid).toFixed(2)} | Baki: Rs.${Number(
      bill.baki_amount
    ).toFixed(2)}`;
    message = `*${shop} - Bill Receipt*\n${lines}\n----------------\n${paymentSummary}${upiPart}\nDhonnobad!`;
  } else {
    const paymentSummary = `Total: Rs.${Number(bill.total_amount).toFixed(2)}\nCash: Rs.${Number(
      bill.cash_paid
    ).toFixed(2)} | UPI: Rs.${Number(bill.upi_paid).toFixed(2)} | Credit: Rs.${Number(
      bill.baki_amount
    ).toFixed(2)}`;
    message = `*${shop} - Bill Receipt*\n${lines}\n----------------\n${paymentSummary}${upiPart}\nThank you!`;
  }

  const prefix = cleanPhone.length === 10 ? `91${cleanPhone}` : '';
  return `https://wa.me/${prefix}?text=${encodeURIComponent(message)}`;
}
