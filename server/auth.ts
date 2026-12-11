import {
  createHmac,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'crypto';
import { promisify } from 'util';
import { UserRole } from '../src/types';

const scrypt = promisify(scryptCallback);
const PASSWORD_KEY_LENGTH = 64;
const TOKEN_LIFETIME_SECONDS = 60 * 60 * 24 * 7;

export interface AuthIdentity {
  id: string;
  role: UserRole;
}

function encodeBase64Url(value: Buffer | string) {
  return Buffer.from(value).toString('base64url');
}

export function getAuthSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret && (process.env.NODE_ENV === 'production' || process.env.VERCEL)) {
    throw new Error('AUTH_SECRET must be configured for production.');
  }
  if (secret && secret.length < 32) {
    throw new Error('AUTH_SECRET must be at least 32 characters long.');
  }
  return secret || 'local-development-only-secret';
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const key = (await scrypt(password, salt, PASSWORD_KEY_LENGTH)) as Buffer;
  return `scrypt$${salt}$${key.toString('hex')}`;
}

export function isHashedPassword(password: string) {
  return password.startsWith('scrypt$');
}

export async function verifyPassword(password: string, storedPassword: string) {
  if (!isHashedPassword(storedPassword)) {
    const submitted = Buffer.from(password);
    const stored = Buffer.from(storedPassword);
    return submitted.length === stored.length && timingSafeEqual(submitted, stored);
  }

  const [, salt, storedKeyHex] = storedPassword.split('$');
  if (!salt || !storedKeyHex || !/^[a-f0-9]+$/i.test(storedKeyHex)) return false;

  const storedKey = Buffer.from(storedKeyHex, 'hex');
  if (storedKey.length !== PASSWORD_KEY_LENGTH) return false;

  const submittedKey = (await scrypt(password, salt, PASSWORD_KEY_LENGTH)) as Buffer;
  return timingSafeEqual(submittedKey, storedKey);
}

export function createAuthToken(identity: AuthIdentity) {
  const now = Math.floor(Date.now() / 1000);
  const payload = encodeBase64Url(
    JSON.stringify({
      sub: identity.id,
      role: identity.role,
      iat: now,
      exp: now + TOKEN_LIFETIME_SECONDS,
    })
  );
  const signature = createHmac('sha256', getAuthSecret()).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyAuthToken(token: string): AuthIdentity | null {
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) return null;

  const expected = createHmac('sha256', getAuthSecret()).update(payload).digest();
  const actual = Buffer.from(signature, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const validRoles: UserRole[] = ['student', 'teacher', 'kurikulum', 'kepalasekolah', 'admin'];
    if (
      typeof decoded.sub !== 'string' ||
      !validRoles.includes(decoded.role) ||
      typeof decoded.exp !== 'number' ||
      decoded.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return { id: decoded.sub, role: decoded.role };
  } catch {
    return null;
  }
}
