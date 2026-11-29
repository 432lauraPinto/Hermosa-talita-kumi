const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function loadTotp() {
  const modPath = path.join(__dirname, '..', 'frontend', 'src', 'utils', 'totpClient.js');
  return await import(pathToFileURL(modPath).href);
}

describe('Motor TOTP RFC 6238 en Web Crypto (totpClient.js)', () => {
  it('codifica y decodifica Base32 RFC 4648 correctamente', async () => {
    const { encodeBase32, decodeBase32, generarSecretoBase32 } = await loadTotp();
    // Vector oficial RFC 4648: "12345678901234567890" -> GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ
    const ascii = new TextEncoder().encode('12345678901234567890');
    const b32 = encodeBase32(ascii);
    assert.equal(b32, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');

    const decoded = decodeBase32(b32);
    assert.deepEqual(Array.from(decoded), Array.from(ascii));

    const secreto = generarSecretoBase32(20);
    assert.equal(secreto.length, 32);
    assert.match(secreto, /^[A-Z2-7]+$/);
  });

  it('cumple los vectores oficiales SHA-1 del RFC 6238 (8 dígitos y 6 dígitos)', async () => {
    const { encodeBase32, generarCodigoTotp } = await loadTotp();
    const secretB32 = encodeBase32(new TextEncoder().encode('12345678901234567890'));

    // RFC 6238 Appendix B (SHA-1, X=30):
    // T = 59s -> 94287082 (6 últimos dígitos: 287082)
    assert.equal(await generarCodigoTotp(secretB32, 59 * 1000, { digits: 8 }), '94287082');
    assert.equal(await generarCodigoTotp(secretB32, 59 * 1000, { digits: 6 }), '287082');

    // T = 1111111109s -> 07081804 (6 últimos dígitos: 081804)
    assert.equal(await generarCodigoTotp(secretB32, 1111111109 * 1000, { digits: 8 }), '07081804');
    assert.equal(await generarCodigoTotp(secretB32, 1111111109 * 1000, { digits: 6 }), '081804');

    // T = 1234567890s -> 89005924 (6 últimos dígitos: 005924)
    assert.equal(await generarCodigoTotp(secretB32, 1234567890 * 1000, { digits: 8 }), '89005924');
    assert.equal(await generarCodigoTotp(secretB32, 1234567890 * 1000, { digits: 6 }), '005924');
  });

  it('valida códigos con tolerancia ±1 paso, rechaza expirados y bloquea replay', async () => {
    const { generarSecretoBase32, generarCodigoTotp, verificarCodigoTotp, construirOtpauthUri } = await loadTotp();
    const secret = generarSecretoBase32();
    const t0 = 1795800000 * 1000;

    const uri = construirOtpauthUri({ email: 'admin@talitakumi.com', secretB32: secret });
    assert.ok(uri.startsWith('otpauth://totp/Hermosa%20Talita%20Kumi:admin%40talitakumi.com?'));
    assert.ok(uri.includes(`secret=${secret}`));

    const codeNow = await generarCodigoTotp(secret, t0);
    const ok1 = await verificarCodigoTotp(secret, codeNow, { nowMs: t0 });
    assert.equal(ok1.valido, true);
    assert.equal(typeof ok1.step, 'number');

    // Replay del mismo paso debe ser rechazado
    const replay = await verificarCodigoTotp(secret, codeNow, { nowMs: t0, lastUsedStep: ok1.step });
    assert.equal(replay.valido, false);
    assert.match(replay.motivo, /ya fue utilizado/i);

    // Tolerancia de 1 paso atrás (+30 s) válida si es paso nuevo
    const okDrift = await verificarCodigoTotp(secret, codeNow, { nowMs: t0 + 30 * 1000 });
    assert.equal(okDrift.valido, true);

    // 3 pasos después (+90 s) debe expirar
    const expired = await verificarCodigoTotp(secret, codeNow, { nowMs: t0 + 90 * 1000 });
    assert.equal(expired.valido, false);

    // Código de formato inválido
    const badFmt = await verificarCodigoTotp(secret, 'abc123', { nowMs: t0 });
    assert.equal(badFmt.valido, false);
  });

  it('genera 8 códigos de recuperación únicos y valida hashes SHA-256 con un solo uso', async () => {
    const { generarCodigosRecuperacion, verificarCodigoRecuperacion } = await loadTotp();
    const { plainCodes, hashedCodes } = await generarCodigosRecuperacion(8);

    assert.equal(plainCodes.length, 8);
    assert.equal(hashedCodes.length, 8);
    assert.equal(new Set(plainCodes).size, 8);
    plainCodes.forEach((c) => assert.match(c, /^HTK-[A-Z0-9]{4}-[A-Z0-9]{4}$/));

    // Acepta con o sin guiones/minúsculas
    const res = await verificarCodigoRecuperacion(plainCodes[2].toLowerCase().replace(/-/g, ''), hashedCodes);
    assert.equal(res.valido, true);
    assert.equal(res.index, 2);

    // Marcado como usado ya no sirve
    hashedCodes[2].used = true;
    const reuse = await verificarCodigoRecuperacion(plainCodes[2], hashedCodes);
    assert.equal(reuse.valido, false);

    const wrong = await verificarCodigoRecuperacion('HTK-AAAA-BBBB', hashedCodes);
    assert.equal(wrong.valido, false);
  });
});
