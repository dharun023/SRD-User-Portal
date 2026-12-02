import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';

export const SESSION_COOKIE_NAME = 'srd_staff_session';

function getSessionSecretBytes() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'SESSION_SECRET must be configured with at least 32 characters in production.'
      );
    }
    return new TextEncoder().encode('dev-only-insecure-srd-session-secret-change-me');
  }
  return new TextEncoder().encode(secret);
}

export function getSessionTtlSeconds() {
  const hours = Number(process.env.SESSION_TTL_HOURS || 12);
  return Math.max(1, hours) * 3600;
}

export async function hashPassword(plainText) {
  return bcrypt.hash(plainText, 12);
}

export async function verifyPassword(plainText, passwordHash) {
  if (!plainText || !passwordHash) return false;
  return bcrypt.compare(plainText, passwordHash);
}

export async function createSessionToken(staffUser) {
  const ttlSeconds = getSessionTtlSeconds();
  return new SignJWT({
    username: staffUser.username,
    role: staffUser.role,
    fullName: staffUser.full_name || staffUser.fullName || '',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(staffUser.id))
    .setIssuer('srd-customer-portal')
    .setAudience('srd-staff')
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(getSessionSecretBytes());
}

export async function verifySessionToken(token) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSessionSecretBytes(), {
      issuer: 'srd-customer-portal',
      audience: 'srd-staff',
    });
    if (!payload.sub) return null;
    return {
      id: payload.sub,
      username: payload.username,
      role: payload.role,
      fullName: payload.fullName || '',
    };
  } catch {
    return null;
  }
}
