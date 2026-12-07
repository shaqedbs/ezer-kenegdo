import type { BiometricCredentialRecord } from '../types/material';

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toBase64Url(bytes: Uint8Array): string {
  return toBase64(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(b64url: string): Uint8Array {
  const padded =
    b64url.replace(/-/g, '+').replace(/_/g, '/') +
    '==='.slice((b64url.length + 3) % 4);
  return fromBase64(padded);
}

export async function hashPin(
  pin: string,
  existingSalt?: string,
): Promise<{ hash: string; salt: string }> {
  const saltBytes = existingSalt
    ? fromBase64(existingSalt)
    : crypto.getRandomValues(new Uint8Array(16));
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: 120000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return {
    hash: toBase64(new Uint8Array(derivedBits)),
    salt: toBase64(saltBytes),
  };
}

export async function verifyPin(
  pin: string,
  expectedHash: string,
  salt: string,
): Promise<boolean> {
  if (!pin || !expectedHash || !salt) return false;
  const { hash } = await hashPin(pin, salt);
  return hash === expectedHash;
}

export async function isBiometricSupported(): Promise<boolean> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential) {
    return false;
  }
  try {
    const pkc = PublicKeyCredential as unknown as {
      getClientCapabilities?: () => Promise<{
        passkeyPlatformAuthenticator?: boolean;
        userVerifyingPlatformAuthenticator?: boolean;
      }>;
      isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean>;
    };

    if (typeof pkc.getClientCapabilities === 'function') {
      const caps = await pkc.getClientCapabilities();
      if (
        caps.passkeyPlatformAuthenticator ||
        caps.userVerifyingPlatformAuthenticator
      ) {
        return true;
      }
    }

    if (
      typeof pkc.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
    ) {
      return await pkc.isUserVerifyingPlatformAuthenticatorAvailable();
    }
  } catch {
    return false;
  }
  return false;
}

export async function registerDeviceBiometric(
  ownerEmail: string,
  teacherName: string,
): Promise<BiometricCredentialRecord> {
  const supported = await isBiometricSupported();
  if (!supported) {
    throw new Error(
      'הדפדפן או המכשיר הנוכחי אינם תומכים בזיהוי ביומטרי (טביעת אצבע / פנים).',
    );
  }

  const challengeBytes = crypto.getRandomValues(new Uint8Array(32));
  const userIdBytes = crypto.getRandomValues(new Uint8Array(16));
  const rpId = window.location.hostname;

  const creationJson = {
    challenge: toBase64Url(challengeBytes),
    rp: {
      id: rpId,
      name: 'עזר כנגדו - אורות רש"י',
    },
    user: {
      id: toBase64Url(userIdBytes),
      name: ownerEmail || 'teacher@orotrashi',
      displayName: teacherName || 'מורה אורות רש"י',
    },
    pubKeyCredParams: [
      { type: 'public-key' as const, alg: -7 },
      { type: 'public-key' as const, alg: -257 },
    ],
    authenticatorSelection: {
      authenticatorAttachment: 'platform' as const,
      residentKey: 'required' as const,
      requireResidentKey: true,
      userVerification: 'required' as const,
    },
    timeout: 60000,
    attestation: 'none' as const,
  };

  const pkc = PublicKeyCredential as unknown as {
    parseCreationOptionsFromJSON?: (
      json: unknown,
    ) => PublicKeyCredentialCreationOptions;
  };

  const publicKey =
    typeof pkc.parseCreationOptionsFromJSON === 'function'
      ? pkc.parseCreationOptionsFromJSON(creationJson)
      : ({
          ...creationJson,
          challenge: challengeBytes,
          user: {
            ...creationJson.user,
            id: userIdBytes,
          },
        } as unknown as PublicKeyCredentialCreationOptions);

  try {
    const credential = (await navigator.credentials.create({
      publicKey,
    })) as PublicKeyCredential | null;

    if (!credential) {
      throw new Error('הרשמת טביעת האצבע בוטלה.');
    }

    const rawIdBytes = new Uint8Array(credential.rawId);
    return {
      id: credential.id,
      rawIdBase64Url: toBase64Url(rawIdBytes),
      createdAt: new Date().toISOString(),
      label: /Android/i.test(navigator.userAgent)
        ? 'טביעת אצבע / פנים במכשיר האנדרואיד'
        : 'זיהוי ביומטרי במכשיר זה',
    };
  } catch (err) {
    const e = err as DOMException;
    if (e.name === 'NotAllowedError') {
      throw new Error('פעולת הזיהוי הביומטרי בוטלה או פג זמנה.');
    }
    if (e.name === 'InvalidStateError') {
      throw new Error('כבר קיים מפתח זיהוי רשום למכשיר זה.');
    }
    if (e.name === 'SecurityError') {
      throw new Error(
        'זיהוי ביומטרי מחייב כתובת HTTPS מאובטחת (כמו GitHub Pages).',
      );
    }
    throw new Error(e.message || 'לא ניתן היה להפעיל זיהוי ביומטרי במכשיר זה.');
  }
}

let activeAuthAbort: AbortController | null = null;

export async function authenticateDeviceBiometric(
  record: BiometricCredentialRecord,
): Promise<boolean> {
  if (!record?.rawIdBase64Url) return false;

  activeAuthAbort?.abort();
  activeAuthAbort = new AbortController();

  const challengeBytes = crypto.getRandomValues(new Uint8Array(32));
  const rpId = window.location.hostname;

  const requestJson = {
    challenge: toBase64Url(challengeBytes),
    rpId,
    allowCredentials: [
      {
        type: 'public-key' as const,
        id: record.rawIdBase64Url,
        transports: ['internal' as const],
      },
    ],
    userVerification: 'required' as const,
    timeout: 60000,
  };

  const pkc = PublicKeyCredential as unknown as {
    parseRequestOptionsFromJSON?: (
      json: unknown,
    ) => PublicKeyCredentialRequestOptions;
  };

  const publicKey =
    typeof pkc.parseRequestOptionsFromJSON === 'function'
      ? pkc.parseRequestOptionsFromJSON(requestJson)
      : ({
          ...requestJson,
          challenge: challengeBytes,
          allowCredentials: [
            {
              type: 'public-key',
              id: fromBase64Url(record.rawIdBase64Url),
              transports: ['internal'],
            },
          ],
        } as unknown as PublicKeyCredentialRequestOptions);

  try {
    const assertion = (await navigator.credentials.get({
      publicKey,
      signal: activeAuthAbort.signal,
    })) as PublicKeyCredential | null;

    if (!assertion) return false;
    return (
      assertion.id === record.id ||
      toBase64Url(new Uint8Array(assertion.rawId)) === record.rawIdBase64Url
    );
  } catch (err) {
    const e = err as DOMException;
    if (e.name === 'NotAllowedError' || e.name === 'AbortError') {
      return false;
    }
    throw new Error(e.message || 'שגיאה באימות הביומטרי.');
  }
}
