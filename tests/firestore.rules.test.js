const fs = require('fs');
const path = require('path');
const { describe, it, before, after, beforeEach } = require('node:test');
const {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} = require('@firebase/rules-unit-testing');
const { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } = require('firebase/firestore');

const PROJECT_ID = 'demo-hermosa-talita-kumi';

let testEnv;

before(async () => {
  const rules = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8');
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules,
    },
  });
});

after(async () => {
  if (testEnv) await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', 'admin-1'), {
      nombre: 'Admin',
      telefono: '+591 70000001',
      email: 'admin@htk.bo',
      role: 'admin',
      sucursales: [],
      activo: true,
    });
    await setDoc(doc(db, 'users', 'enc-vf'), {
      nombre: 'Encargada VF',
      telefono: '+591 70000002',
      email: 'vf@htk.bo',
      role: 'encargado',
      sucursales: ['villa-fatima'],
      activo: true,
    });
    await setDoc(doc(db, 'users', 'cli-a'), {
      nombre: 'Cliente A',
      telefono: '+591 71111111',
      email: 'a@htk.bo',
      role: 'cliente',
      sucursales: [],
      activo: true,
    });
    await setDoc(doc(db, 'users', 'cli-b'), {
      nombre: 'Cliente B',
      telefono: '+591 72222222',
      email: 'b@htk.bo',
      role: 'cliente',
      sucursales: [],
      activo: true,
    });
    await setDoc(doc(db, 'users', 'cli-inactivo'), {
      nombre: 'Cliente Inactivo',
      telefono: '+591 73333333',
      email: 'inactivo@htk.bo',
      role: 'cliente',
      sucursales: [],
      activo: false,
    });

    await setDoc(doc(db, 'servicios', 's1'), {
      nombre: 'Limpieza facial',
      precio: 150,
      duracionMin: 60,
      activo: true,
    });
    await setDoc(doc(db, 'citas', 'cita-a-vf'), {
      clienteId: 'cli-a',
      sucursalId: 'villa-fatima',
      servicioId: 's1',
      fecha: '2026-12-01',
      hora: '10:00',
      estado: 'pendiente',
    });
    await setDoc(doc(db, 'citas', 'cita-b-upea'), {
      clienteId: 'cli-b',
      sucursalId: 'upea',
      servicioId: 's1',
      fecha: '2026-12-01',
      hora: '11:00',
      estado: 'pendiente',
    });
    await setDoc(doc(db, 'pagos', 'pago-b'), {
      clienteId: 'cli-b',
      sucursalId: 'upea',
      monto: 100,
    });
    await setDoc(doc(db, 'inventario', 'villa-fatima_p1'), {
      sucursalId: 'villa-fatima',
      productoId: 'p1',
      stock: 10,
    });
    await setDoc(doc(db, 'inventario', 'upea_p1'), {
      sucursalId: 'upea',
      productoId: 'p1',
      stock: 5,
    });
    await setDoc(doc(db, 'auditoria', 'aud-1'), {
      accion: 'CITA_CREADA',
    });
    await setDoc(doc(db, 'chats', 'chat-1'), {
      uid: 'cli-a',
    });
    await setDoc(doc(db, 'ocupacion', 'villa-fatima_2026-12-01'), {
      sucursalId: 'villa-fatima',
      fecha: '2026-12-01',
      bloques: [{ hora: '10:00', duracionMin: 60, estado: 'pendiente' }],
    });
    await setDoc(doc(db, 'promociones', 'promo-1'), {
      titulo: 'Promo Global',
      precioHabitual: 200,
      precioPromocional: 150,
      porcentajeDescuento: 25,
      activa: true,
    });
    await setDoc(doc(db, 'disponibilidad_productos', 'p1'), {
      productoId: 'p1',
      sucursalesDisponibles: { 'villa-fatima': true, upea: false },
    });
    await setDoc(doc(db, 'solicitudes_producto', 'sol-a-vf'), {
      clienteId: 'cli-a',
      sucursalPreferida: 'villa-fatima',
      estado: 'recibida',
    });
    await setDoc(doc(db, 'avisos', 'aviso-vf'), {
      destinatarioUid: 'enc-vf',
      sucursalId: 'villa-fatima',
      mensaje: 'Nueva reserva',
      leido: false,
    });
  });
});

describe('Reglas de seguridad de Firestore (firestore.rules)', () => {
  it('catálogo es público para lectura, pero solo admin puede escribir', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const cliDb = testEnv.authenticatedContext('cli-a').firestore();
    const adminDb = testEnv.authenticatedContext('admin-1').firestore();

    await assertSucceeds(getDoc(doc(anonDb, 'servicios', 's1')));
    await assertFails(updateDoc(doc(cliDb, 'servicios', 's1'), { precio: 1 }));
    await assertSucceeds(updateDoc(doc(adminDb, 'servicios', 's1'), { precio: 160 }));
  });

  it('un cliente lee sus propias citas pero NO lee citas ni pagos ajenos', async () => {
    const cliADb = testEnv.authenticatedContext('cli-a').firestore();

    await assertSucceeds(getDoc(doc(cliADb, 'citas', 'cita-a-vf')));
    await assertFails(getDoc(doc(cliADb, 'citas', 'cita-b-upea')));
    await assertFails(getDoc(doc(cliADb, 'pagos', 'pago-b')));
  });

  it('un encargado accede a su sucursal pero NO accede a otra sucursal', async () => {
    const encDb = testEnv.authenticatedContext('enc-vf').firestore();

    await assertSucceeds(getDoc(doc(encDb, 'citas', 'cita-a-vf')));
    await assertSucceeds(getDoc(doc(encDb, 'inventario', 'villa-fatima_p1')));

    await assertFails(getDoc(doc(encDb, 'citas', 'cita-b-upea')));
    await assertFails(getDoc(doc(encDb, 'inventario', 'upea_p1')));
  });

  it('nadie escribe directamente en citas ni inventario desde el navegador', async () => {
    const cliDb = testEnv.authenticatedContext('cli-a').firestore();
    const encDb = testEnv.authenticatedContext('enc-vf').firestore();
    const adminDb = testEnv.authenticatedContext('admin-1').firestore();

    await assertFails(setDoc(doc(cliDb, 'citas', 'nueva'), { clienteId: 'cli-a' }));
    await assertFails(setDoc(doc(encDb, 'citas', 'nueva'), { sucursalId: 'villa-fatima' }));
    await assertFails(setDoc(doc(adminDb, 'citas', 'nueva'), { sucursalId: 'villa-fatima' }));

    await assertFails(updateDoc(doc(encDb, 'inventario', 'villa-fatima_p1'), { stock: 999 }));
    await assertFails(updateDoc(doc(adminDb, 'inventario', 'villa-fatima_p1'), { stock: 999 }));
  });

  it('un usuario puede editar sus datos de perfil permitidos pero NO role, activo ni campos prohibidos', async () => {
    const cliADb = testEnv.authenticatedContext('cli-a').firestore();

    await assertSucceeds(
      updateDoc(doc(cliADb, 'users', 'cli-a'), {
        nombre: 'Cliente A Editado',
        telefono: '+591 79999999',
        sucursalPreferida: 'villa-fatima',
        aceptaWhatsapp: true,
        fechaNacimiento: '1995-04-12',
      })
    );

    await assertFails(updateDoc(doc(cliADb, 'users', 'cli-a'), { role: 'admin' }));
    await assertFails(updateDoc(doc(cliADb, 'users', 'cli-a'), { sucursales: ['villa-fatima'] }));
    await assertFails(updateDoc(doc(cliADb, 'users', 'cli-a'), { activo: false }));
    await assertFails(updateDoc(doc(cliADb, 'users', 'cli-a'), { tipoPiel: 'Seca' }));
  });

  it('solo admin lee auditoria y chats; usuarios inactivos quedan bloqueados', async () => {
    const encDb = testEnv.authenticatedContext('enc-vf').firestore();
    const adminDb = testEnv.authenticatedContext('admin-1').firestore();
    const inactivoDb = testEnv.authenticatedContext('cli-inactivo').firestore();

    await assertFails(getDoc(doc(encDb, 'auditoria', 'aud-1')));
    await assertFails(getDoc(doc(encDb, 'chats', 'chat-1')));
    await assertSucceeds(getDoc(doc(adminDb, 'auditoria', 'aud-1')));
    await assertSucceeds(getDoc(doc(adminDb, 'chats', 'chat-1')));

    await assertFails(updateDoc(doc(inactivoDb, 'users', 'cli-inactivo'), { nombre: 'Hack' }));
  });

  it('ocupacion exige sesión; promociones y disponibilidad_productos bloquean escritura cliente; avisos y solicitudes respetan rol/sede', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const cliADb = testEnv.authenticatedContext('cli-a').firestore();
    const cliBDb = testEnv.authenticatedContext('cli-b').firestore();
    const encDb = testEnv.authenticatedContext('enc-vf').firestore();
    const adminDb = testEnv.authenticatedContext('admin-1').firestore();

    // Ocupación: denegada sin sesión, permitida con sesión, escritura bloqueada
    await assertFails(getDoc(doc(anonDb, 'ocupacion', 'villa-fatima_2026-12-01')));
    await assertSucceeds(getDoc(doc(cliADb, 'ocupacion', 'villa-fatima_2026-12-01')));
    await assertFails(setDoc(doc(adminDb, 'ocupacion', 'villa-fatima_2026-12-01'), { bloques: [] }));

    // Promociones y disponibilidad_productos: lectura pública, escritura bloqueada incluso para admin (solo Functions)
    await assertSucceeds(getDoc(doc(anonDb, 'promociones', 'promo-1')));
    await assertFails(updateDoc(doc(adminDb, 'promociones', 'promo-1'), { porcentajeDescuento: 90 }));
    await assertSucceeds(getDoc(doc(anonDb, 'disponibilidad_productos', 'p1')));
    await assertFails(updateDoc(doc(adminDb, 'disponibilidad_productos', 'p1'), { disponibleGeneral: false }));

    // Solicitudes de producto: dueño y staff de sede leen, otro cliente no
    await assertSucceeds(getDoc(doc(cliADb, 'solicitudes_producto', 'sol-a-vf')));
    await assertSucceeds(getDoc(doc(encDb, 'solicitudes_producto', 'sol-a-vf')));
    await assertFails(getDoc(doc(cliBDb, 'solicitudes_producto', 'sol-a-vf')));

    // Avisos internos: solo destinatario staff de esa sede
    await assertSucceeds(getDoc(doc(encDb, 'avisos', 'aviso-vf')));
    await assertFails(getDoc(doc(cliADb, 'avisos', 'aviso-vf')));
    await assertFails(getDoc(doc(adminDb, 'avisos', 'aviso-vf')));

    // Preferencias de sonido: solo el propio usuario con booleano válido
    await assertSucceeds(setDoc(doc(encDb, 'preferencias_usuario', 'enc-vf'), { alertaSonoraReservas: false }));
    await assertFails(setDoc(doc(cliADb, 'preferencias_usuario', 'enc-vf'), { alertaSonoraReservas: false }));

    // Consultas LIST de encargado (las que usa el Panel en tiempo real)
    await assertSucceeds(
      getDocs(query(collection(encDb, 'avisos'), where('destinatarioUid', '==', 'enc-vf'), where('sucursalId', '==', 'villa-fatima')))
    );
    await assertSucceeds(
      getDocs(query(collection(encDb, 'avisos'), where('destinatarioUid', '==', 'enc-vf'), where('sucursalId', 'in', ['villa-fatima'])))
    );
    await assertFails(
      getDocs(query(collection(encDb, 'avisos'), where('destinatarioUid', '==', 'enc-vf')))
    );
    await assertSucceeds(
      getDocs(query(collection(encDb, 'inventario'), where('sucursalId', '==', 'villa-fatima')))
    );
    await assertFails(
      getDocs(query(collection(encDb, 'inventario'), where('sucursalId', '==', 'upea')))
    );
    await assertSucceeds(
      getDocs(query(collection(encDb, 'citas'), where('sucursalId', '==', 'villa-fatima')))
    );
    await assertFails(
      getDocs(query(collection(encDb, 'citas'), where('sucursalId', '==', 'upea')))
    );
  });

  it('2FA (mfa_config / mfa_sessions): bloquea datos operativos sin sesión verificada, desbloquea con auth_time y permite reset admin', async () => {
    const AUTH_TIME = 1795800000;
    const encMfaDb = testEnv.authenticatedContext('enc-vf', { auth_time: AUTH_TIME }).firestore();
    const adminDb = testEnv.authenticatedContext('admin-1', { auth_time: AUTH_TIME }).firestore();
    const cliDb = testEnv.authenticatedContext('cli-a', { auth_time: AUTH_TIME }).firestore();

    // Activar mfa_config para enc-vf SIN mfa_sessions todavía
    await assertSucceeds(
      setDoc(doc(encMfaDb, 'mfa_config', 'enc-vf'), {
        enabled: true,
        secretB32: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
        backupCodesHash: [],
        failedAttempts: 0,
        lockedUntil: null,
        lastUsedStep: null,
      })
    );

    // Nadie más (ni admin ni otro cliente) puede leer mfa_config de enc-vf
    await assertFails(getDoc(doc(adminDb, 'mfa_config', 'enc-vf')));
    await assertFails(getDoc(doc(cliDb, 'mfa_config', 'enc-vf')));

    // Mientras NO exista mfa_sessions con verifiedAuthTime == auth_time, enc-vf queda bloqueado en citas e inventario
    await assertFails(getDoc(doc(encMfaDb, 'citas', 'cita-a-vf')));
    await assertFails(getDoc(doc(encMfaDb, 'inventario', 'villa-fatima_p1')));

    // Pero sí puede leer su propio perfil y su propia mfa_config para completar 2FA
    await assertSucceeds(getDoc(doc(encMfaDb, 'users', 'enc-vf')));
    await assertSucceeds(getDoc(doc(encMfaDb, 'mfa_config', 'enc-vf')));

    // No puede guardar un verifiedAuthTime falso distinto a su auth_time
    await assertFails(
      setDoc(doc(encMfaDb, 'mfa_sessions', 'enc-vf'), {
        verifiedAuthTime: AUTH_TIME - 100,
        verifiedAt: new Date(),
      })
    );

    // Al verificar 2FA para su auth_time actual, se desbloquea acceso operativo
    await assertSucceeds(
      setDoc(doc(encMfaDb, 'mfa_sessions', 'enc-vf'), {
        verifiedAuthTime: AUTH_TIME,
        verifiedAt: new Date(),
      })
    );
    await assertSucceeds(getDoc(doc(encMfaDb, 'citas', 'cita-a-vf')));
    await assertSucceeds(getDoc(doc(encMfaDb, 'inventario', 'villa-fatima_p1')));

    // En un nuevo login (nuevo auth_time), vuelve a quedar bloqueado automáticamente
    const encNuevoLoginDb = testEnv.authenticatedContext('enc-vf', { auth_time: AUTH_TIME + 500 }).firestore();
    await assertFails(getDoc(doc(encNuevoLoginDb, 'citas', 'cita-a-vf')));

    // El admin puede restablecer (eliminar) el 2FA de enc-vf sin leer su secreto y bajar mfaEnabled a false
    await assertSucceeds(deleteDoc(doc(adminDb, 'mfa_config', 'enc-vf')));
    await assertSucceeds(deleteDoc(doc(adminDb, 'mfa_sessions', 'enc-vf')));
    await assertSucceeds(updateDoc(doc(adminDb, 'users', 'enc-vf'), { mfaEnabled: false }));
    await assertFails(updateDoc(doc(adminDb, 'users', 'enc-vf'), { mfaEnabled: true }));

    // Tras reset administrativo, enc-vf recupera acceso inmediato
    await assertSucceeds(getDoc(doc(encNuevoLoginDb, 'citas', 'cita-a-vf')));
  });
});
