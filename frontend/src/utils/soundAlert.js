/**
 * Motor de alerta sonora breve vía Web Audio API (sin archivos de terceros ni licencias externas).
 * - Se prepara en la primera interacción del usuario (p. ej. al pulsar «Ingresar a la plataforma»).
 * - Nunca reproduce sonido al cargar la web.
 * - Si el navegador bloquea el audio, retorna `{ reproducido: false, bloqueadoPorNavegador: true }`.
 */

let audioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  return audioCtx;
}

export async function prepararAudioEnInteraccion() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx.state === 'running';
  } catch (_err) {
    return false;
  }
}

export async function reproducirAvisoSonoro() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return { reproducido: false, bloqueadoPorNavegador: true };

    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (ctx.state !== 'running') {
      return { reproducido: false, bloqueadoPorNavegador: true };
    }

    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

    // Dos notas armónicas suaves y breves (Do5 -> Mi5)
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(523.25, now);
    osc1.connect(gain);
    osc1.start(now);
    osc1.stop(now + 0.16);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(659.25, now + 0.15);
    osc2.connect(gain);
    osc2.start(now + 0.15);
    osc2.stop(now + 0.38);

    return { reproducido: true, bloqueadoPorNavegador: false };
  } catch (_err) {
    return { reproducido: false, bloqueadoPorNavegador: true };
  }
}
