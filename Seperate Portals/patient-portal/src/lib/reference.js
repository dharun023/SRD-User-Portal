import crypto from 'crypto';

const REF_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export function generateReferenceNumber(length = 8) {
  const bytes = crypto.randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += REF_ALPHABET[bytes[i] % REF_ALPHABET.length];
  }
  return `SRD-${code}`;
}

export function normalizeMobileNumber(rawMobile) {
  const digits = String(rawMobile || '').replace(/\D/g, '');
  if (digits.startsWith('00') && digits.length > 10) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function generateSecureToken(byteLength = 24) {
  return crypto.randomBytes(byteLength).toString('hex');
}
