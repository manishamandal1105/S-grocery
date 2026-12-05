const UNIT_LABELS_BN = {
  kg: 'কেজি',
  g: 'গ্রাম',
  L: 'লিটার',
  ml: 'মিলি',
  pcs: 'পিস',
  pkt: 'প্যাকেট',
};

const UNIT_LABELS_EN = {
  kg: ['kg', 'kg'],
  g: ['gram', 'grams'],
  L: ['liter', 'liters'],
  ml: ['ml', 'ml'],
  pcs: ['piece', 'pieces'],
  pkt: ['packet', 'packets'],
};

/**
 * Checks whether the browser supports Web Speech Synthesis.
 */
export function isSpeechSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

/**
 * Stops any active Web Speech Synthesis utterance.
 */
export function stopSpeaking() {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore speech cancel errors
  }
}

/**
 * Converts a cart item quantity and unit into human-friendly spoken phrasing
 * (for example, `0.25 kg` -> `250 grams`, `2 pkt` -> `2 packets`).
 */
export function formatSpokenQtyUnit(qty, unit = '', lang = 'en') {
  const num = Number(qty || 0);
  const isBn = lang === 'bn';

  if (unit === 'kg' && num > 0 && num < 1) {
    const grams = Math.round(num * 1000);
    return isBn
      ? `${grams} গ্রাম`
      : `${grams} ${grams === 1 ? 'gram' : 'grams'}`;
  }

  if (unit === 'L' && num > 0 && num < 1) {
    const ml = Math.round(num * 1000);
    return isBn ? `${ml} মিলি` : `${ml} ml`;
  }

  const cleanNum = Number.isInteger(num)
    ? String(num)
    : String(Number(num.toFixed(3)));

  if (isBn) {
    const bnUnit = UNIT_LABELS_BN[unit] || unit;
    return bnUnit ? `${cleanNum} ${bnUnit}` : cleanNum;
  }

  const enPair = UNIT_LABELS_EN[unit];
  const enUnit = enPair ? (num === 1 ? enPair[0] : enPair[1]) : unit;
  return enUnit ? `${cleanNum} ${enUnit}` : cleanNum;
}

/**
 * Builds the natural spoken summary sentence for the current billing cart and total.
 */
export function buildBillSpeechText({ cart = [], totalAmount = 0, lang = 'en' }) {
  if (!Array.isArray(cart) || cart.length === 0) return '';

  const isBn = lang === 'bn';
  const itemPhrases = cart.map(
    (item) => `${item.product_name}, ${formatSpokenQtyUnit(item.qty, item.unit, lang)}`
  );
  const itemsText = itemPhrases.join('; ');

  const totalNum = Number(totalAmount || 0);
  const spokenTotal = Number.isInteger(totalNum)
    ? String(totalNum)
    : totalNum.toFixed(2).replace(/\.?0+$/, '');

  return isBn
    ? `${itemsText}। মোট বিল ${spokenTotal} টাকা।`
    : `${itemsText}. Total ${spokenTotal} rupees.`;
}

function pickPreferredVoice(targetLang) {
  try {
    const voices = window.speechSynthesis.getVoices() || [];
    const prefix = targetLang === 'bn-IN' ? 'bn' : 'en-in';
    const fallbackPrefix = targetLang === 'bn-IN' ? 'bn' : 'en';
    return (
      voices.find((v) => v.lang?.toLowerCase().startsWith(prefix)) ||
      voices.find((v) => v.lang?.toLowerCase().startsWith(fallbackPrefix)) ||
      null
    );
  } catch {
    return null;
  }
}

/**
 * Speaks the current bill summary using browser-native SpeechSynthesis.
 */
export function speakBillSummary({ cart, totalAmount, lang = 'en', onStart, onEnd }) {
  if (!isSpeechSupported()) return false;
  const text = buildBillSpeechText({ cart, totalAmount, lang });
  if (!text) return false;

  try {
    window.speechSynthesis.cancel();
    const utterance = new window.SpeechSynthesisUtterance(text);
    const targetLang = lang === 'bn' ? 'bn-IN' : 'en-IN';
    utterance.lang = targetLang;
    utterance.rate = 0.95;

    const preferredVoice = pickPreferredVoice(targetLang);
    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    utterance.onstart = () => {
      if (onStart) onStart();
    };
    utterance.onend = () => {
      if (onEnd) onEnd();
    };
    utterance.onerror = () => {
      if (onEnd) onEnd();
    };

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    if (onEnd) onEnd();
    return false;
  }
}
