/**
 * Web Crypto SHA-256 + per-secret salt hashing utilities (100% offline-first).
 * Supports seamless verification of both SHA-256 hashes (`sha256$<salt>$<hex>`)
 * and legacy `bg3_` hashes so existing local profiles never break.
 */

const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // Excludes ambiguous 0/O/1/I/L
const TEMP_PASS_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateSalt(byteLength = 16): string {
  const arr = new Uint8Array(byteLength);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(arr);
}

/** Deterministic fallback hash if Web Crypto subtle is unavailable in a non-secure context */
export function hashLegacySecret(secret: string, salt: string): string {
  const normalized = `${salt}::bg-v3::${secret.trim()}`;
  let h1 = 0xdeadbeef ^ normalized.length;
  let h2 = 0x41c6ce57 ^ normalized.length;
  for (let round = 0; round < 4; round++) {
    for (let i = 0; i < normalized.length; i++) {
      const ch = normalized.charCodeAt(i) + round * 31;
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `bg3_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function hashSecretSha256(secret: string, providedSalt?: string): Promise<string> {
  const clean = secret.trim();
  const salt = providedSalt ?? generateSalt(16);

  if (
    typeof crypto !== 'undefined' &&
    crypto.subtle &&
    typeof TextEncoder !== 'undefined'
  ) {
    const encoder = new TextEncoder();
    const payload = encoder.encode(`brain-gym-v4::${salt}::${clean}`);
    const digest = await crypto.subtle.digest('SHA-256', payload);
    const hex = bytesToHex(new Uint8Array(digest));
    return `sha256$${salt}$${hex}`;
  }

  return hashLegacySecret(clean, salt);
}

export async function verifySecretHash(
  secret: string,
  storedHash: string,
  legacySalt = ''
): Promise<boolean> {
  const clean = secret.trim();
  if (!clean || !storedHash) return false;

  if (storedHash.startsWith('sha256$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    if (!salt || !expectedHex) return false;
    const computed = await hashSecretSha256(clean, salt);
    return computed === storedHash;
  }

  if (storedHash.startsWith('bg3_')) {
    return hashLegacySecret(clean, legacySalt) === storedHash;
  }

  return false;
}

/**
 * Generates a unique 12-character Admin Recovery Key formatted as `BG-XXXX-XXXX-XXXX`.
 */
export function generateAdminRecoveryKey(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const chars = Array.from(bytes).map(
    (b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length]!
  );
  return `BG-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars
    .slice(8, 12)
    .join('')}`;
}

/** Normalizes user-entered recovery key (case-insensitive, trims whitespace) */
export function normalizeRecoveryKey(raw: string): string {
  const stripped = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const core = stripped.startsWith('BG') ? stripped.slice(2) : stripped;
  if (core.length === 12) {
    return `BG-${core.slice(0, 4)}-${core.slice(4, 8)}-${core.slice(8, 12)}`;
  }
  return raw.trim().toUpperCase();
}

/** Generates a readable 8-character temporary password/PIN for Admin-assisted user resets */
export function generateTemporaryPassword(): string {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const suffix = Array.from(bytes)
    .map((b) => TEMP_PASS_ALPHABET[b % TEMP_PASS_ALPHABET.length]!)
    .join('');
  return `BG-${suffix}`;
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
