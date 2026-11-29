const { HttpsError } = require('firebase-functions/v2/https');
const { db, FieldValue } = require('../lib/firebase');
const { registrarAuditoria } = require('../lib/audit');
const { puedeOperarSucursal } = require('../lib/auth');
const { redondearBs } = require('../lib/money');
const { ahoraBolivia } = require('../lib/time');

/**
 * Permite al encargado activar/desactivar la disponibilidad de un servicio solo en su sucursal,
 * y al administrador configurar además precio y duración particulares por sucursal.
 */
async function actualizarDisponibilidadServicioSucursalCore({
  actor,
  servicioId,
  sucursalId,
  disponible,
  precioOverride = null,
  duracionOverride = null,
}) {
  if (!servicioId || !sucursalId || typeof disponible !== 'boolean') {
    throw new HttpsError('invalid-argument', 'Debes indicar servicioId, sucursalId y disponible (boolean).');
  }
  if (!puedeOperarSucursal(actor, sucursalId)) {
    throw new HttpsError('permission-denied', 'No tienes permiso para modificar servicios en esta sucursal.');
  }

  const esAdmin = actor.role === 'admin';
  if (!esAdmin && (precioOverride !== null || duracionOverride !== null)) {
    throw new HttpsError(
      'permission-denied',
      'Solo el administrador general puede modificar precios o duraciones.'
    );
  }

  const servRef = db.collection('servicios').doc(String(servicioId));
  const snap = await servRef.get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Servicio no encontrado.');
  }

  const actual = snap.data();
  const sucursalesSet = new Set(Array.isArray(actual.sucursales) ? actual.sucursales : []);
  if (disponible) sucursalesSet.add(sucursalId);
  else sucursalesSet.delete(sucursalId);

  const overrides = { ...(actual.overridesPorSucursal || {}) };
  const prevOv = { ...(overrides[sucursalId] || {}) };
  prevOv.disponible = disponible;

  if (esAdmin) {
    if (precioOverride === '' || precioOverride === null) delete prevOv.precio;
    else if (Number(precioOverride) > 0) prevOv.precio = redondearBs(precioOverride);

    if (duracionOverride === '' || duracionOverride === null) delete prevOv.duracionMin;
    else if (Number(duracionOverride) > 0) prevOv.duracionMin = Math.round(Number(duracionOverride));
  }

  overrides[sucursalId] = prevOv;

  await servRef.update({
    sucursales: Array.from(sucursalesSet),
    overridesPorSucursal: overrides,
    actualizadoEn: FieldValue.serverTimestamp(),
  });

  await registrarAuditoria({
    accion: 'SERVICIO_SUCURSAL_ACTUALIZADO',
    modulo: 'catalogo',
    entidadId: servicioId,
    sucursalId,
    usuarioId: actor.uid,
    usuarioEmail: actor.email || null,
    usuarioRol: actor.role,
    detalle: { disponible, override: prevOv },
  });

  return { servicioId, sucursalId, disponible, override: prevOv };
}

/**
 * Registra un paquete de N sesiones para un cliente (si paquetesHabilitados está activo).
 */
async function registrarPaqueteClienteCore({ actor, clienteId, sucursalId, paqueteServicioId, notas = '' }) {
  if (!clienteId || !sucursalId || !paqueteServicioId) {
    throw new HttpsError('invalid-argument', 'Debes indicar clienteId, sucursalId y paqueteServicioId.');
  }
  if (!puedeOperarSucursal(actor, sucursalId)) {
    throw new HttpsError('permission-denied', 'No tienes permiso para operar en esta sucursal.');
  }

  const [cfgSnap, paqSnap, cliSnap, sucSnap] = await Promise.all([
    db.collection('configuracion').doc('general').get(),
    db.collection('paquetes_servicios').doc(String(paqueteServicioId)).get(),
    db.collection('users').doc(String(clienteId)).get(),
    db.collection('sucursales').doc(String(sucursalId)).get(),
  ]);

  if (cfgSnap.exists && cfgSnap.data().paquetesHabilitados === false) {
    throw new HttpsError('failed-precondition', 'Los paquetes de sesiones se encuentran desactivados en configuración.');
  }
  if (!paqSnap.exists || paqSnap.data().activo === false) {
    throw new HttpsError('not-found', 'Paquete de sesiones no encontrado o inactivo.');
  }
  if (!cliSnap.exists) throw new HttpsError('not-found', 'Cliente no encontrado.');
  if (!sucSnap.exists) throw new HttpsError('not-found', 'Sucursal no encontrada.');

  const paq = paqSnap.data();
  const totalSesiones = Number(paq.numeroSesiones || 4);

  const ref = db.collection('paquetes_clientes').doc();
  const docData = {
    clienteId: String(clienteId),
    clienteNombre: cliSnap.data().nombre || 'Cliente',
    sucursalId: String(sucursalId),
    sucursalNombre: sucSnap.data().nombre,
    paqueteServicioId: String(paqueteServicioId),
    servicioId: paq.servicioId,
    nombrePaquete: paq.nombre,
    precioPaquete: redondearBs(paq.precioPaquete),
    sesionesTotales: totalSesiones,
    sesionesConsumidas: 0,
    sesionesRestantes: totalSesiones,
    activo: true,
    notas: String(notas || '').slice(0, 300),
    fechaStr: ahoraBolivia().fecha,
    creadoPor: actor.uid,
    creadoEn: FieldValue.serverTimestamp(),
  };

  await ref.set(docData);

  await registrarAuditoria({
    accion: 'PAQUETE_CLIENTE_REGISTRADO',
    modulo: 'tratamientos',
    entidadId: ref.id,
    sucursalId,
    usuarioId: actor.uid,
    usuarioEmail: actor.email || null,
    usuarioRol: actor.role,
    detalle: { clienteId, nombrePaquete: paq.nombre, sesionesTotales: totalSesiones },
  });

  return { id: ref.id, ...docData };
}

/**
 * Descuenta 1 sesión consumida de un paquete de cliente de forma transaccional.
 */
async function consumirSesionPaqueteCore({ actor, paqueteClienteId, notas = '' }) {
  if (!paqueteClienteId) {
    throw new HttpsError('invalid-argument', 'Debes indicar paqueteClienteId.');
  }

  const ref = db.collection('paquetes_clientes').doc(String(paqueteClienteId));

  return await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'Paquete de cliente no encontrado.');

    const actual = snap.data();
    if (!puedeOperarSucursal(actor, actual.sucursalId)) {
      throw new HttpsError('permission-denied', 'No tienes permiso sobre esta sucursal.');
    }
    if (!actual.activo || Number(actual.sesionesRestantes) <= 0) {
      throw new HttpsError('failed-precondition', 'Este paquete ya no tiene sesiones disponibles.');
    }

    const nuevasConsumidas = Number(actual.sesionesConsumidas) + 1;
    const nuevasRestantes = Number(actual.sesionesTotales) - nuevasConsumidas;
    const sigueActivo = nuevasRestantes > 0;

    tx.update(ref, {
      sesionesConsumidas: nuevasConsumidas,
      sesionesRestantes: nuevasRestantes,
      activo: sigueActivo,
      ultimaSesionFecha: ahoraBolivia().fecha,
      actualizadoEn: FieldValue.serverTimestamp(),
    });

    await registrarAuditoria(
      {
        accion: 'PAQUETE_SESION_CONSUMIDA',
        modulo: 'tratamientos',
        entidadId: paqueteClienteId,
        sucursalId: actual.sucursalId,
        usuarioId: actor.uid,
        usuarioEmail: actor.email || null,
        usuarioRol: actor.role,
        detalle: { sesionesConsumidas: nuevasConsumidas, sesionesRestantes: nuevasRestantes, notas },
      },
      tx
    );

    return {
      id: paqueteClienteId,
      sesionesConsumidas: nuevasConsumidas,
      sesionesRestantes: nuevasRestantes,
      activo: sigueActivo,
    };
  });
}

module.exports = {
  actualizarDisponibilidadServicioSucursalCore,
  registrarPaqueteClienteCore,
  consumirSesionPaqueteCore,
};
