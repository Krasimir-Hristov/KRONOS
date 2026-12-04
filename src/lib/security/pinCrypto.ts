import 'server-only';
import crypto from 'node:crypto';
import {
  PIN_REGEX,
  PIN_SESSION_TTL_SECONDS,
  pinCookiePayloadSchema,
  type PinCookiePayload,
} from '@/features/auth';

const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_OPTIONS = {
  N: 16_384,
  r: 8,
  p: 1,
} as const;
const SALT_BYTES = 16;
const SALT_HEX_REGEX = /^[0-9a-f]{32}$/i;
const HASH_HEX_REGEX = /^[0-9a-f]{128}$/i;
const BASE64URL_REGEX = /^[A-Za-z0-9_-]+$/;

const deriveScryptKey = (pin: string, salt: Buffer): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    crypto.scrypt(pin, salt, SCRYPT_KEY_LENGTH, SCRYPT_OPTIONS, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(derivedKey);
    });
  });

export const hashPin = async (pin: string): Promise<string> => {
  if (!PIN_REGEX.test(pin)) {
    throw new Error('PIN must be exactly 6 numeric digits.');
  }

  const saltBuffer = crypto.randomBytes(SALT_BYTES);
  const saltHex = saltBuffer.toString('hex');
  const derivedKey = await deriveScryptKey(pin, saltBuffer);

  return `scrypt$${saltHex}$${derivedKey.toString('hex')}`;
};

export const verifyPinHash = async (pin: string, storedHash: string): Promise<boolean> => {
  if (!PIN_REGEX.test(pin) || typeof storedHash !== 'string') {
    return false;
  }

  const parts = storedHash.split('$');
  if (parts.length !== 3) {
    return false;
  }

  const [algorithm, saltHex, hashHex] = parts;
  if (algorithm !== 'scrypt' || !SALT_HEX_REGEX.test(saltHex) || !HASH_HEX_REGEX.test(hashHex)) {
    return false;
  }

  try {
    const saltBuffer = Buffer.from(saltHex, 'hex');
    const expectedBuffer = Buffer.from(hashHex, 'hex');
    const derivedBuffer = await deriveScryptKey(pin, saltBuffer);

    if (expectedBuffer.length !== derivedBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(expectedBuffer, derivedBuffer);
  } catch {
    return false;
  }
};

export const signPinSessionToken = (
  userId: string,
  secret: string,
  nowSeconds?: number
): string => {
  if (!secret) {
    throw new Error('PIN signing secret must not be empty.');
  }

  const iat = Math.floor(nowSeconds ?? Date.now() / 1000);
  const payload: PinCookiePayload = {
    userId,
    iat,
    exp: iat + PIN_SESSION_TTL_SECONDS,
  };

  const parsedPayload = pinCookiePayloadSchema.parse(payload);
  const payloadB64 = Buffer.from(JSON.stringify(parsedPayload), 'utf8').toString('base64url');
  const sigB64 = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');

  return `${payloadB64}.${sigB64}`;
};

export const verifyPinSessionToken = (
  token: string | undefined,
  expectedUserId: string,
  secret: string,
  nowSeconds?: number
): PinCookiePayload | null => {
  if (!token || !expectedUserId || !secret) {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }

  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64 || !BASE64URL_REGEX.test(payloadB64) || !BASE64URL_REGEX.test(sigB64)) {
    return null;
  }

  try {
    const expectedSigB64 = crypto
      .createHmac('sha256', secret)
      .update(payloadB64)
      .digest('base64url');

    const expectedSigBuf = Buffer.from(expectedSigB64, 'utf8');
    const actualSigBuf = Buffer.from(sigB64, 'utf8');

    if (expectedSigBuf.length !== actualSigBuf.length) {
      return null;
    }

    if (!crypto.timingSafeEqual(expectedSigBuf, actualSigBuf)) {
      return null;
    }

    const decodedJson = Buffer.from(payloadB64, 'base64url').toString('utf8');
    const parsedJson: unknown = JSON.parse(decodedJson);
    const parsedPayload = pinCookiePayloadSchema.safeParse(parsedJson);

    if (!parsedPayload.success) {
      return null;
    }

    const now = Math.floor(nowSeconds ?? Date.now() / 1000);
    if (parsedPayload.data.userId !== expectedUserId || parsedPayload.data.exp <= now) {
      return null;
    }

    return parsedPayload.data;
  } catch {
    return null;
  }
};

export const buildPinCookieOptions = (isProduction: boolean) => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: isProduction,
  path: '/',
  maxAge: PIN_SESSION_TTL_SECONDS,
});
