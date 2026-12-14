import { describe, expect, it } from 'vitest';
import { hashPassword, signJwt, verifyJwt, verifyPassword } from '../src/common/security';

describe('security', () => {
  it('password scrypt', async () => {
    const h = await hashPassword('rahasia123');
    expect(await verifyPassword('rahasia123', h)).toBe(true);
    expect(await verifyPassword('salah', h)).toBe(false);
  });
  it('jwt HS256: valid, tanda tangan palsu, kedaluwarsa', () => {
    const t = signJwt({ sub: 'u1', tv: 0 }, 's'.repeat(32), 1);
    expect(verifyJwt(t, 's'.repeat(32))?.sub).toBe('u1');
    expect(verifyJwt(t, 'x'.repeat(32))).toBeNull();
    const [h, , sig] = t.split('.');
    const forged = Buffer.from(JSON.stringify({ sub: 'admin', tv: 0, exp: 9e9 })).toString('base64url');
    expect(verifyJwt(`${h}.${forged}.${sig}`, 's'.repeat(32))).toBeNull();
    expect(verifyJwt(signJwt({ sub: 'u1', tv: 0 }, 's'.repeat(32), -1), 's'.repeat(32))).toBeNull();
  });
});
