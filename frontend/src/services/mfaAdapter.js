import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import {
  construirOtpauthUri,
  formatearSecretoManual,
  generarCodigosRecuperacion,
  generarSecretoBase32,
  verificarCodigoRecuperacion,
  verificarCodigoTotp,
} from '../utils/totpClient';

/**
 * Adaptador 2FA (Google Authenticator — TOTP RFC 6238).
 *
 * Modo por defecto: `spark` (100 % Plan Gratuito de Firebase / Emulador local, sin Cloud Functions ni Blaze).
 * - Usa Web Crypto API (`totpClient.js`) + documentos privados en Firestore:
 *   - `mfa_config/{uid}` (secreto Base32, hashes SHA-256 de códigos de respaldo, intentos y anti-replay)
 *   - `mfa_sessions/{uid}` (`verifiedAuthTime` vinculado al `auth_time` del JWT actual)
 * - Preparado para conmutarse en el futuro a `VITE_MFA_MODE=server` sin modificar ninguna pantalla.
 */
export const MFA_MODE = import.meta.env.VITE_MFA_MODE || 'spark';

const MAX_INTENTOS_FALLIDOS = 5;
const BLOQUEO_MS = 15 * 60 * 1000; // 15 minutos

export async function obtenerAuthTimeActual(firebaseUser) {
  if (!firebaseUser) return null;
  const tokenResult = await firebaseUser.getIdTokenResult();
  const raw = tokenResult?.claims?.auth_time;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : null;
}

/**
 * Paso 1 del asistente: genera secreto aleatorio en memoria (aún NO activa 2FA hasta confirmar el código).
 */
export function iniciarConfiguracionMfa({ email }) {
  const secretB32 = generarSecretoBase32(20);
  const otpauthUrl = construirOtpauthUri({
    email: email || 'usuario@talitakumi.com',
    secretB32,
    issuer: 'Hermosa Talita Kumi',
  });
  return {
    secretB32,
    secretManual: formatearSecretoManual(secretB32),
    otpauthUrl,
  };
}

/**
 * Paso 2 del asistente: confirma el primer código de 6 dígitos de Google Authenticator,
 * activa 2FA en Firestore y devuelve los 8 códigos de recuperación una única vez.
 */
export async function confirmarActivacionMfa({ firebaseUser, secretB32, codigo }) {
  if (!firebaseUser?.uid) {
    throw new Error('Debes iniciar sesión para activar 2FA.');
  }

  const check = await verificarCodigoTotp(secretB32, codigo, { ventana: 1 });
  if (!check.valido) {
    throw new Error(check.motivo || 'El código de 6 dígitos no coincide. Revisa Google Authenticator.');
  }

  const authTime = await obtenerAuthTimeActual(firebaseUser);
  if (!authTime) {
    throw new Error('No se pudo leer la marca temporal de tu sesión. Vuelve a iniciar sesión.');
  }

  const { plainCodes, hashedCodes } = await generarCodigosRecuperacion(8);
  const uid = firebaseUser.uid;

  // 1. Marcar la sesión actual como verificada ANTES de activar mfa_config (evita auto-bloqueo)
  await setDoc(doc(db, 'mfa_sessions', uid), {
    verifiedAuthTime: authTime,
    verifiedAt: serverTimestamp(),
  });

  // 2. Guardar configuración 2FA del usuario
  await setDoc(doc(db, 'mfa_config', uid), {
    enabled: true,
    secretB32: String(secretB32).toUpperCase().replace(/[^A-Z2-7]/g, ''),
    backupCodesHash: hashedCodes,
    failedAttempts: 0,
    lockedUntil: null,
    lastUsedStep: check.step,
    updatedAt: serverTimestamp(),
  });

  // 3. Reflejar estado booleano visible para el panel de usuarios
  await updateDoc(doc(db, 'users', uid), {
    mfaEnabled: true,
    updatedAt: serverTimestamp(),
  });

  return {
    ok: true,
    backupCodes: plainCodes,
  };
}

/**
 * Verifica el segundo factor al iniciar sesión (código TOTP de 6 dígitos o código de recuperación).
 * Aplica bloqueo temporal tras 5 fallos consecutivos y anti-replay por paso de 30 s.
 */
export async function verificarSegundoFactor({ firebaseUser, codigo, esCodigoRecuperacion = false }) {
  if (!firebaseUser?.uid) {
    throw new Error('Tu sesión expiró. Vuelve a iniciar sesión.');
  }

  const uid = firebaseUser.uid;
  const cfgRef = doc(db, 'mfa_config', uid);
  const cfgSnap = await getDoc(cfgRef);

  if (!cfgSnap.exists() || cfgSnap.data().enabled !== true) {
    return { ok: true, metodo: 'no_requerido' };
  }

  const cfg = cfgSnap.data();
  const ahora = Date.now();

  if (cfg.lockedUntil && Number(cfg.lockedUntil) > ahora) {
    const minRestantes = Math.max(1, Math.ceil((Number(cfg.lockedUntil) - ahora) / 60000));
    throw new Error(
      `Demasiados intentos fallidos. Intenta nuevamente en ${minRestantes} minuto(s) o solicita ayuda al administrador.`
    );
  }

  const authTime = await obtenerAuthTimeActual(firebaseUser);
  if (!authTime) {
    throw new Error('No se pudo validar tu token de sesión. Inicia sesión nuevamente.');
  }

  let valido = false;
  let nuevoLastUsedStep = cfg.lastUsedStep ?? null;
  let nuevosBackups = Array.isArray(cfg.backupCodesHash) ? [...cfg.backupCodesHash] : [];
  let motivoFallo = 'Código incorrecto o expirado.';

  if (esCodigoRecuperacion) {
    const res = await verificarCodigoRecuperacion(codigo, nuevosBackups);
    if (res.valido && res.index >= 0) {
      valido = true;
      nuevosBackups[res.index] = { ...nuevosBackups[res.index], used: true };
    } else {
      motivoFallo = 'Código de recuperación inválido o ya utilizado.';
    }
  } else {
    const res = await verificarCodigoTotp(cfg.secretB32, codigo, {
      ventana: 1,
      lastUsedStep: cfg.lastUsedStep ?? null,
      nowMs: ahora,
    });
    if (res.valido) {
      valido = true;
      nuevoLastUsedStep = res.step;
    } else {
      motivoFallo = res.motivo || motivoFallo;
    }
  }

  if (!valido) {
    const intentos = Number(cfg.failedAttempts || 0) + 1;
    const bloqueadoHasta = intentos >= MAX_INTENTOS_FALLIDOS ? ahora + BLOQUEO_MS : null;
    await setDoc(cfgRef, {
      enabled: true,
      secretB32: cfg.secretB32,
      backupCodesHash: nuevosBackups,
      failedAttempts: bloqueadoHasta ? 0 : intentos,
      lockedUntil: bloqueadoHasta,
      lastUsedStep: cfg.lastUsedStep ?? null,
      updatedAt: serverTimestamp(),
    });

    if (bloqueadoHasta) {
      throw new Error('Alcanzaste 5 intentos fallidos. La verificación 2FA quedó bloqueada por 15 minutos.');
    }
    const restantes = MAX_INTENTOS_FALLIDOS - intentos;
    throw new Error(`${motivoFallo} (Te quedan ${restantes} intento(s)).`);
  }

  // Éxito: actualizar config (limpiar intentos / marcar paso o backup) y autorizar sesión actual
  await setDoc(cfgRef, {
    enabled: true,
    secretB32: cfg.secretB32,
    backupCodesHash: nuevosBackups,
    failedAttempts: 0,
    lockedUntil: null,
    lastUsedStep: nuevoLastUsedStep,
    updatedAt: serverTimestamp(),
  });

  await setDoc(doc(db, 'mfa_sessions', uid), {
    verifiedAuthTime: authTime,
    verifiedAt: serverTimestamp(),
  });

  return {
    ok: true,
    metodo: esCodigoRecuperacion ? 'backup_code' : 'totp',
    codigosRestantes: nuevosBackups.filter((b) => !b.used).length,
  };
}

/**
 * Desactiva 2FA del usuario autenticado exigiendo un código TOTP o de recuperación válido.
 */
export async function desactivarMfa({ firebaseUser, codigo, esCodigoRecuperacion = false }) {
  if (!firebaseUser?.uid) {
    throw new Error('Debes iniciar sesión.');
  }

  const uid = firebaseUser.uid;
  const cfgSnap = await getDoc(doc(db, 'mfa_config', uid));
  if (!cfgSnap.exists() || cfgSnap.data().enabled !== true) {
    await updateDoc(doc(db, 'users', uid), { mfaEnabled: false, updatedAt: serverTimestamp() }).catch(() => {});
    return { ok: true };
  }

  const cfg = cfgSnap.data();
  if (esCodigoRecuperacion) {
    const res = await verificarCodigoRecuperacion(codigo, cfg.backupCodesHash || []);
    if (!res.valido) {
      throw new Error('Código de recuperación inválido o ya utilizado.');
    }
  } else {
    const res = await verificarCodigoTotp(cfg.secretB32, codigo, {
      ventana: 1,
      lastUsedStep: cfg.lastUsedStep ?? null,
    });
    if (!res.valido) {
      throw new Error(res.motivo || 'Debes ingresar un código vigente de Google Authenticator para desactivar 2FA.');
    }
  }

  await updateDoc(doc(db, 'users', uid), {
    mfaEnabled: false,
    updatedAt: serverTimestamp(),
  });
  await deleteDoc(doc(db, 'mfa_config', uid));
  await deleteDoc(doc(db, 'mfa_sessions', uid));

  return { ok: true };
}

/**
 * Regenera 8 códigos de recuperación exigiendo un código TOTP actual válido.
 */
export async function regenerarCodigosRecuperacion({ firebaseUser, codigo }) {
  if (!firebaseUser?.uid) throw new Error('Debes iniciar sesión.');

  const uid = firebaseUser.uid;
  const cfgRef = doc(db, 'mfa_config', uid);
  const cfgSnap = await getDoc(cfgRef);
  if (!cfgSnap.exists() || cfgSnap.data().enabled !== true) {
    throw new Error('No tienes 2FA activado en tu cuenta.');
  }

  const cfg = cfgSnap.data();
  const res = await verificarCodigoTotp(cfg.secretB32, codigo, {
    ventana: 1,
    lastUsedStep: cfg.lastUsedStep ?? null,
  });
  if (!res.valido) {
    throw new Error(res.motivo || 'Código TOTP inválido.');
  }

  const { plainCodes, hashedCodes } = await generarCodigosRecuperacion(8);
  await setDoc(cfgRef, {
    enabled: true,
    secretB32: cfg.secretB32,
    backupCodesHash: hashedCodes,
    failedAttempts: 0,
    lockedUntil: null,
    lastUsedStep: res.step,
    updatedAt: serverTimestamp(),
  });

  return { ok: true, backupCodes: plainCodes };
}

/**
 * Recuperación administrativa (solo Admin General): desactiva el 2FA de un usuario que perdió su celular.
 * El administrador nunca puede leer `mfa_config/{targetUid}` (bloqueado por firestore.rules), solo borrarlo.
 */
export async function resetearMfaAdmin(targetUid) {
  if (!targetUid) throw new Error('UID de usuario inválido.');
  await deleteDoc(doc(db, 'mfa_config', targetUid));
  await deleteDoc(doc(db, 'mfa_sessions', targetUid));
  await updateDoc(doc(db, 'users', targetUid), {
    mfaEnabled: false,
    updatedAt: serverTimestamp(),
  });
  return { ok: true };
}
