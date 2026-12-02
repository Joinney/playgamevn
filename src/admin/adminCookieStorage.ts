/**
 * Secure Cookie Storage Adapter for Supabase Admin Auth (`src/admin/adminCookieStorage.ts`).
 * - Stores Admin JWT sessions strictly in browser Cookies (NEVER localStorage)
 * - Scoped strictly to `Path=/admin` with `SameSite=Strict` (+ `Secure` on HTTPS)
 * - Automatically chunks values > 3000 bytes so large JWT payloads never exceed browser 4KB cookie limits
 * - Expires cleanly after 8 hours (`Max-Age=28800`) and wipes all chunks on logout/role failure
 */

const CHUNK_SIZE = 3000;
const MAX_AGE_SECONDS = 60 * 60 * 8; // 8 hours

function cookieFlags(maxAge: number): string {
  const isHttps = window.location.protocol === 'https:';
  return `Path=/admin; Max-Age=${maxAge}; SameSite=Strict${isHttps ? '; Secure' : ''}`;
}

function readRawCookie(name: string): string | null {
  const prefix = `${encodeURIComponent(name)}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

function writeRawCookie(name: string, value: string, maxAge: number): void {
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; ${cookieFlags(maxAge)}`;
}

function deleteRawCookie(name: string): void {
  document.cookie = `${encodeURIComponent(name)}=; ${cookieFlags(0)}`;
}

export const adminCookieStorage = {
  getItem(key: string): string | null {
    const countStr = readRawCookie(`${key}.n`);
    if (countStr) {
      const count = Number(countStr);
      if (!Number.isFinite(count) || count <= 0 || count > 12) return null;
      let combined = '';
      for (let i = 0; i < count; i++) {
        const chunk = readRawCookie(`${key}.${i}`);
        if (chunk === null) return null;
        combined += chunk;
      }
      return combined;
    }
    return readRawCookie(key);
  },

  setItem(key: string, value: string): void {
    this.removeItem(key);
    if (value.length <= CHUNK_SIZE) {
      writeRawCookie(key, value, MAX_AGE_SECONDS);
      return;
    }
    const chunks: string[] = [];
    for (let i = 0; i < value.length; i += CHUNK_SIZE) {
      chunks.push(value.slice(i, i + CHUNK_SIZE));
    }
    writeRawCookie(`${key}.n`, String(chunks.length), MAX_AGE_SECONDS);
    chunks.forEach((chunk, i) => {
      writeRawCookie(`${key}.${i}`, chunk, MAX_AGE_SECONDS);
    });
  },

  removeItem(key: string): void {
    const countStr = readRawCookie(`${key}.n`);
    const count = countStr ? Math.min(12, Math.max(0, Number(countStr))) : 0;
    deleteRawCookie(key);
    deleteRawCookie(`${key}.n`);
    for (let i = 0; i < Math.max(count, 6); i++) {
      deleteRawCookie(`${key}.${i}`);
    }
  }
};
