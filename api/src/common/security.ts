// ================================================================
// security.ts — Hash password (scrypt, bawaan Node — tanpa modul native) & JWT HS256
// ================================================================
import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(pw, salt, 64);
  return `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [kind, salt, hash] = stored.split('$');
  if (kind !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64url');
  const actual = await scryptAsync(pw, Buffer.from(salt, 'base64url'), expected.length);
  return timingSafeEqual(actual, expected);
}

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const HEADER = b64({ alg: 'HS256', typ: 'JWT' });

export interface TokenPayload {
  sub: string;
  tv: number;
  exp: number;
}

export function signJwt(p: Omit<TokenPayload, 'exp'>, secret: string, days: number): string {
  const body = b64({ ...p, exp: Math.floor(Date.now() / 1000) + days * 86400 });
  const sig = createHmac('sha256', secret).update(`${HEADER}.${body}`).digest('base64url');
  return `${HEADER}.${body}.${sig}`;
}

/** Algoritme dikunci HS256 (header token diabaikan) → tidak bisa diakali "alg: none". */
export function verifyJwt(token: string, secret: string): TokenPayload | null {
  const [h, body, sig] = token.split('.');
  if (!h || !body || !sig) return null;
  const expected = createHmac('sha256', secret).update(`${h}.${body}`).digest();
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString()) as TokenPayload;
    return typeof p.sub === 'string' && typeof p.exp === 'number' && p.exp > Date.now() / 1000 ? p : null;
  } catch {
    return null;
  }
}
