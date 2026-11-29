/**
 * Motor puro TOTP (RFC 6238) + Base32 (RFC 4648) + Códigos de recuperación SHA-256
 * implementado sobre Web Crypto API (`globalThis.crypto.subtle`).
 *
 * - 100 % compatible con Google Authenticator, Microsoft Authenticator y Authy.
 * - Cero dependencias externas de criptografía.
 * - Funciona en navegadores modernos (Firebase Plan Spark / Emulador) y en Node.js 20+.
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BACKUP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin 0/O/1/I para lectura clara

function getCrypto() {
  const c = globalThis.crypto;
  if (!c || !c.subtle || !c.getRandomValues) {
    throw new Error('Web Crypto API no disponible en este navegador.');
  }
  return c;
}

export function encodeBase32(bytes) {
  let bits = 0;
  let value = 0;
  let output = '';

  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(str) {
  const limpio = String(str || '')
    .toUpperCase()
    .replace(/[\s=-]+/g, '');
  if (!limpio) {
    throw new Error('Secreto Base32 vacío.');
  }

  let bits = 0;
  let value = 0;
  const out = [];

  for (let i = 0; i < limpio.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(limpio[i]);
    if (idx === -1) {
      throw new Error(`Carácter Base32 inválido: "${limpio[i]}"`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return new Uint8Array(out);
}

/**
 * Genera un secreto criptográfico aleatorio (160 bits por defecto, estándar recomendado RFC 4226/6238).
 */
export function generarSecretoBase32(byteLength = 20) {
  const bytes = new Uint8Array(byteLength);
  getCrypto().getRandomValues(bytes);
  return encodeBase32(bytes);
}

export function formatearSecretoManual(secretB32) {
  return String(secretB32 || '')
    .toUpperCase()
    .replace(/[^A-Z2-7]/g, '')
    .replace(/(.{4})/g, '$1 ')
    .trim();
}

export function construirOtpauthUri({ email, secretB32, issuer = 'Hermosa Talita Kumi', period = 30, digits = 6 }) {
  const cleanIssuer = String(issuer || 'Hermosa Talita Kumi').trim();
  const cleanEmail = String(email || 'usuario').trim();
  const label = `${encodeURIComponent(cleanIssuer)}:${encodeURIComponent(cleanEmail)}`;
  const params = new URLSearchParams({
    secret: String(secretB32 || '').toUpperCase().replace(/[^A-Z2-7]/g, ''),
    issuer: cleanIssuer,
    algorithm: 'SHA1',
    digits: String(digits),
    period: String(period),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

function stepToBuffer(step) {
  const buf = new ArrayBuffer(8);
  const view = new DataView(buf);
  const high = Math.floor(step / 0x100000000);
  const low = step >>> 0;
  view.setUint32(0, high, false);
  view.setUint32(4, low, false);
  return new Uint8Array(buf);
}

/**
 * Calcula código HOTP/TOTP RFC 6238 usando HMAC-SHA1.
 */
export async function generarCodigoHotp(secretBytes, counter, digits = 6) {
  const cryptoApi = getCrypto();
  const key = await cryptoApi.subtle.importKey(
    'raw',
    secretBytes,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );
  const hmacBuffer = await cryptoApi.subtle.sign('HMAC', key, stepToBuffer(counter));
  const hmac = new Uint8Array(hmacBuffer);
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const mod = 10 ** digits;
  return String(binary % mod).padStart(digits, '0');
}

export function obtenerPasoActual(nowMs = Date.now(), period = 30) {
  return Math.floor(Math.floor(nowMs / 1000) / period);
}

export function segundosRestantesPaso(nowMs = Date.now(), period = 30) {
  const sec = Math.floor(nowMs / 1000);
  return period - (sec % period);
}

export async function generarCodigoTotp(secretB32, nowMs = Date.now(), { period = 30, digits = 6 } = {}) {
  const secretBytes = decodeBase32(secretB32);
  const step = obtenerPasoActual(nowMs, period);
  return await generarCodigoHotp(secretBytes, step, digits);
}

function comparacionConstante(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i += 1) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Verifica un código TOTP de 6 dígitos con tolerancia ±ventana pasos (default ±1 = ±30 s)
 * y control anti-replay mediante `lastUsedStep`.
 */
export async function verificarCodigoTotp(
  secretB32,
  codigoInput,
  { ventana = 1, period = 30, digits = 6, lastUsedStep = null, nowMs = Date.now() } = {}
) {
  const limpio = String(codigoInput || '').replace(/\s+/g, '');
  if (!/^\d+$/.test(limpio) || limpio.length !== digits) {
    return { valido: false, step: null, motivo: `Ingresa un código numérico de ${digits} dígitos.` };
  }

  let secretBytes;
  try {
    secretBytes = decodeBase32(secretB32);
  } catch (_err) {
    return { valido: false, step: null, motivo: 'Configuración 2FA inválida.' };
  }

  const currentStep = obtenerPasoActual(nowMs, period);
  for (let delta = -ventana; delta <= ventana; delta += 1) {
    const candidateStep = currentStep + delta;
    if (candidateStep < 0) continue;
    const expected = await generarCodigoHotp(secretBytes, candidateStep, digits);
    if (comparacionConstante(limpio, expected)) {
      if (lastUsedStep !== null && lastUsedStep !== undefined && candidateStep <= Number(lastUsedStep)) {
        return {
          valido: false,
          step: candidateStep,
          motivo: 'Este código ya fue utilizado. Espera el siguiente código de 6 dígitos en Google Authenticator.',
        };
      }
      return { valido: true, step: candidateStep, motivo: '' };
    }
  }

  return { valido: false, step: null, motivo: 'Código incorrecto o expirado. Verifica la hora de tu dispositivo.' };
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(texto) {
  const data = new TextEncoder().encode(String(texto || ''));
  const digest = await getCrypto().subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export function normalizarCodigoRecuperacion(codigo) {
  return String(codigo || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/**
 * Genera 8 códigos de recuperación legibles (`HTK-XXXX-XXXX`) y sus hashes SHA-256 con salt individual.
 */
export async function generarCodigosRecuperacion(cantidad = 8) {
  const cryptoApi = getCrypto();
  const plainCodes = [];
  const hashedCodes = [];

  for (let i = 0; i < cantidad; i += 1) {
    const rnd = new Uint8Array(8);
    cryptoApi.getRandomValues(rnd);
    let cuerpo = '';
    for (let j = 0; j < 8; j += 1) {
      cuerpo += BACKUP_ALPHABET[rnd[j] % BACKUP_ALPHABET.length];
    }
    const visible = `HTK-${cuerpo.slice(0, 4)}-${cuerpo.slice(4, 8)}`;
    const saltBytes = new Uint8Array(12);
    cryptoApi.getRandomValues(saltBytes);
    const salt = bytesToHex(saltBytes);
    const hash = await sha256Hex(`${salt}:${normalizarCodigoRecuperacion(visible)}`);

    plainCodes.push(visible);
    hashedCodes.push({ salt, hash, used: false });
  }

  return { plainCodes, hashedCodes };
}

export async function verificarCodigoRecuperacion(codigoInput, backupCodesHash = []) {
  const normalizado = normalizarCodigoRecuperacion(codigoInput);
  if (normalizado.length < 8 || !Array.isArray(backupCodesHash)) {
    return { valido: false, index: -1 };
  }

  for (let i = 0; i < backupCodesHash.length; i += 1) {
    const entry = backupCodesHash[i];
    if (!entry || entry.used || !entry.salt || !entry.hash) continue;
    const hashCalculado = await sha256Hex(`${entry.salt}:${normalizado}`);
    if (comparacionConstante(hashCalculado, entry.hash)) {
      return { valido: true, index: i };
    }
  }

  return { valido: false, index: -1 };
}
