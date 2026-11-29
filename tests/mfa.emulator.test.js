const path = require('path');
const { pathToFileURL } = require('url');
const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const { initializeApp, getApps } = require('firebase/app');
const { getAuth, connectAuthEmulator, signInWithEmailAndPassword, signOut } = require('firebase/auth');
const {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} = require('firebase/firestore');

const PROJECT_ID = 'demo-hermosa-talita-kumi';

function getClientSdks() {
  const app =
    getApps().length > 0
      ? getApps()[0]
      : initializeApp({ apiKey: 'demo-api-key', projectId: PROJECT_ID });
  const auth = getAuth(app);
  const db = getFirestore(app);
  if (!globalThis.__MFA_EMU_INIT__) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    globalThis.__MFA_EMU_INIT__ = true;
  }
  return { auth, db };
}

describe('Flujo E2E real de 2FA (Auth Emulator + Firestore Rules + TOTP RFC 6238)', () => {
  it('activa 2FA, bloquea en nuevo login por auth_time, desbloquea con TOTP y permite reset admin', async () => {
    const totp = await import(pathToFileURL(path.join(__dirname, '..', 'frontend', 'src', 'utils', 'totpClient.js')).href);
    const { auth, db } = getClientSdks();

    // 1. Login real como encargado Villa Fátima (sembrado por seed.js)
    const cred1 = await signInWithEmailAndPassword(auth, 'encargado.villafatima@talitakumi.com', 'Encargado123!');
    const uid = cred1.user.uid;
    const token1 = await cred1.user.getIdTokenResult();
    const authTime1 = Number(token1.claims.auth_time);
    assert.ok(Number.isFinite(authTime1) && authTime1 > 0, 'auth_time debe ser un entero Unix en segundos');

    // 2. Generar secreto y activar 2FA (misma secuencia que mfaAdapter.confirmarActivacionMfa)
    const secretB32 = totp.generarSecretoBase32(20);
    const code1 = await totp.generarCodigoTotp(secretB32);
    const check1 = await totp.verificarCodigoTotp(secretB32, code1);
    assert.equal(check1.valido, true);
    const { plainCodes, hashedCodes } = await totp.generarCodigosRecuperacion(8);

    await setDoc(doc(db, 'mfa_sessions', uid), {
      verifiedAuthTime: authTime1,
      verifiedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'mfa_config', uid), {
      enabled: true,
      secretB32,
      backupCodesHash: hashedCodes,
      failedAttempts: 0,
      lockedUntil: null,
      lastUsedStep: check1.step,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', uid), { mfaEnabled: true, updatedAt: serverTimestamp() });

    // Con la sesión verificada aún puede leer su inventario
    const invOk = await getDoc(doc(db, 'inventario', 'villa-fatima_prod-serum-hialuronico'));
    assert.equal(invOk.exists(), true);

    // 3. Cerrar sesión, esperar > 1 segundo para que cambie auth_time, y volver a iniciar sesión
    await signOut(auth);
    await new Promise((r) => setTimeout(r, 1200));

    const cred2 = await signInWithEmailAndPassword(auth, 'encargado.villafatima@talitakumi.com', 'Encargado123!');
    const token2 = await cred2.user.getIdTokenResult();
    const authTime2 = Number(token2.claims.auth_time);
    assert.ok(authTime2 > authTime1, `Nuevo auth_time (${authTime2}) debe superar al anterior (${authTime1})`);

    // Sin verificar 2FA en el nuevo login, leer inventario debe ser RECHAZADO por firestore.rules
    await assert.rejects(
      () => getDoc(doc(db, 'inventario', 'villa-fatima_prod-serum-hialuronico')),
      /permission-denied|Missing or insufficient permissions/i
    );

    // 4. Verificar usando uno de los códigos de recuperación
    const cfgSnap = await getDoc(doc(db, 'mfa_config', uid));
    assert.equal(cfgSnap.exists(), true);
    const cfg = cfgSnap.data();
    const backupCheck = await totp.verificarCodigoRecuperacion(plainCodes[0], cfg.backupCodesHash);
    assert.equal(backupCheck.valido, true);

    await setDoc(doc(db, 'mfa_sessions', uid), {
      verifiedAuthTime: authTime2,
      verifiedAt: serverTimestamp(),
    });

    // Ahora vuelve a estar desbloqueado en Firestore
    const invUnblocked = await getDoc(doc(db, 'inventario', 'villa-fatima_prod-serum-hialuronico'));
    assert.equal(invUnblocked.exists(), true);

    // 5. Login como Admin y resetear 2FA del encargado sin poder leer su mfa_config
    await signOut(auth);
    await signInWithEmailAndPassword(auth, 'admin@talitakumi.com', 'Admin123!');
    await assert.rejects(
      () => getDoc(doc(db, 'mfa_config', uid)),
      /permission-denied|Missing or insufficient permissions/i
    );
    await deleteDoc(doc(db, 'mfa_config', uid));
    await deleteDoc(doc(db, 'mfa_sessions', uid));
    await updateDoc(doc(db, 'users', uid), { mfaEnabled: false, updatedAt: serverTimestamp() });

    const userAfter = await getDoc(doc(db, 'users', uid));
    assert.equal(userAfter.data().mfaEnabled, false);
    await signOut(auth);
  });
});
