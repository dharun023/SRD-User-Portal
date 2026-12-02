import crypto from 'crypto';

// Unambiguous Crockford-style uppercase alphanumeric alphabet (omits 0, O, 1, I, L)
const REF_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/**
 * Generates an unpredictable submission reference number such as SRD-7K4M9P2X.
 */
export function generateReferenceNumber(length = 8) {
  const bytes = crypto.randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += REF_ALPHABET[bytes[i] % REF_ALPHABET.length];
  }
  return `SRD-${code}`;
}

/**
 * Normalizes a mobile number to digits-only for indexing and duplicate detection.
 * If a 12-digit number begins with common country prefixes like 91 or 1, keeps full digits
 * while stripping spaces, dashes, parentheses, and leading '+'.
 */
export function normalizeMobileNumber(rawMobile) {
  const digits = String(rawMobile || '').replace(/\D/g, '');
  // Strip leading 00 international exit prefix if present
  if (digits.startsWith('00') && digits.length > 10) {
    return digits.slice(2);
  }
  // If 11 digits starting with a single trunk '0' (e.g. 09876543210), normalize to last 10
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

/**
 * Computes whole years of age from a YYYY-MM-DD date string.
 */
export function computeAgeFromDob(dobString) {
  if (!dobString) return null;
  const dob = new Date(`${dobString}T00:00:00Z`);
  if (Number.isNaN(dob.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age >= 0 && age <= 130 ? age : null;
}

/**
 * Generates a cryptographically random opaque token.
 */
export function generateSecureToken(byteLength = 24) {
  return crypto.randomBytes(byteLength).toString('hex');
}
