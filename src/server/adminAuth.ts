import crypto from 'crypto';
import { NextFunction, Response } from 'express';
import { store } from '../db/index.ts';
import { AuthRequest } from '../middleware/auth.ts';

const RUNTIME_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.ADMIN_SESSION_SECRET || RUNTIME_FALLBACK_SECRET;
}

export function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasscodeHash(passcode: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(passcode, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function signDemoSessionToken(uid: string, email: string): string {
  const exp = Date.now() + 1000 * 60 * 60 * 8; // 8 hours
  const payload = Buffer.from(JSON.stringify({ uid, email, exp, kind: 'demo' })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  return `demo.${payload}.${sig}`;
}

export function verifyDemoSessionToken(token: string): { uid: string; email: string } | null {
  if (!token.startsWith('demo.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');
  const a = Buffer.from(sigB64);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (parsed.kind !== 'demo' || typeof parsed.uid !== 'string' || typeof parsed.email !== 'string') {
      return null;
    }
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    return { uid: parsed.uid, email: parsed.email };
  } catch {
    return null;
  }
}

export function signAdminSessionToken(uid: string, email: string): string {
  const exp = Date.now() + 1000 * 60 * 60 * 8; // 8 hours
  const payload = Buffer.from(JSON.stringify({ uid, email, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyAdminSessionToken(token: string, expectedUid: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');
  const a = Buffer.from(sigB64);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (parsed.uid !== expectedUid) return false;
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return false;
    return true;
  } catch {
    return false;
  }
}

export async function getAdminPasscodeMode(): Promise<{
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
  storedHash?: string;
}> {
  const envCode = (process.env.ADMIN_ACCESS_PASSCODE || '').trim();
  if (envCode.length > 0) {
    return { configured: true, mode: 'env' };
  }
  const cred = store.tables.adminCredentials.find((c) => c.keyName === 'primary_admin_passcode');
  if (cred) {
    return { configured: true, mode: 'claimed', storedHash: cred.passcodeHash };
  }
  return { configured: false, mode: 'unclaimed' };
}

export const requireAdminSession = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.dbUser || req.dbUser.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  const sessionToken = req.headers['x-admin-session'];
  if (typeof sessionToken !== 'string' || !verifyAdminSessionToken(sessionToken, req.dbUser.uid)) {
    return res.status(401).json({
      error: 'Separate admin session verification required.',
      code: 'ADMIN_PASSCODE_REQUIRED',
    });
  }
  next();
};
