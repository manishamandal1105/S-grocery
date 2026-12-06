/**
 * Shared input sanitizers & validators for Indian mobile numbers, auth identifiers,
 * UPI IDs, and prices across all forms.
 */

export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const UPI_ID_REGEX = /^[\w.-]{2,}@[a-zA-Z0-9.-]{2,}$/;

/**
 * Keeps only numeric digits and caps at 10 characters for Indian mobile inputs.
 */
export function sanitizeIndianPhone(value) {
  return String(value || '')
    .replace(/\D/g, '')
    .slice(0, 10);
}

/**
 * Filters Sign In / Sign Up identifier input:
 * - If starting with a digit, locks to digit-only max 10 characters (mobile mode)
 * - If starting with a letter, strips spaces so user can type an email address
 */
export function filterAuthIdentifierInput(value) {
  const raw = String(value || '').replace(/\s/g, '');
  if (!raw) return '';
  if (/^\d/.test(raw)) {
    return raw.replace(/\D/g, '').slice(0, 10);
  }
  return raw;
}

export function isValidIndianMobile(value) {
  return INDIAN_MOBILE_REGEX.test(String(value || '').trim());
}

export function isValidEmail(value) {
  return EMAIL_REGEX.test(String(value || '').trim());
}

export function isValidUpiId(value) {
  return UPI_ID_REGEX.test(String(value || '').trim());
}

export function validateAuthIdentifier(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return 'invalid_mobile';
  if (trimmed.includes('@') || /[a-zA-Z]/.test(trimmed)) {
    return isValidEmail(trimmed) ? 'ok' : 'invalid_email';
  }
  return isValidIndianMobile(trimmed) ? 'ok' : 'invalid_mobile';
}
