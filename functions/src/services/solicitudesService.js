const { HttpsError } = require('firebase-functions/v2/https');
const { db, FieldValue } = require('../lib/firebase');
const { registrarAuditoria } = require('../lib/audit');
const { puedeOperarSucursal } = require('../lib/auth');
const { ahoraBolivia } = require('../lib/time');
const { esTransicionSolicitudValida } = require('../lib/domain');

/**
 * Solicitudes de producto (SIN compra web, SIN carrito, SIN descuento ni reserva de stock).
 * El stock se descuenta únicamente cuando personal autorizado registra una venta presencial.
 */
async function crearSolicitudProductoCore({ actor, items = [], sucursalPreferida, observaciones = '' }) {
  if (!sucursalPreferida) {
    throw new HttpsError('invalid-argument', 'Debes indicar la sucursal preferida para coordinar tu solicitud.');
  }
  if (!Array.isArray(items) || items.length === 0 || items.length > 10) {
    throw new HttpsError('invalid-argument', 'Debes incluir entre 1 y 10 productos en tu solicitud.');
  }

  const sucSnap = await db.collection('sucursales').doc(String(sucursalPreferida)).get();
  if (!sucSnap.exists || sucSnap.data().activa === false) {
    throw new HttpsError('not-found', 'Sucursal preferida no encontrada o inactiva.');
  }
  const sucursal = sucSnap.data();

  const itemsNormalizados = [];
  for (const item of items) {
    const productoId = String(item?.productoId || '').trim();
    const cantidad = Number(item?.cantidad);
    if (!productoId || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > 20) {
      throw new HttpsError('invalid-argument', 'Cada producto debe tener una cantidad entera entre 1 y 20.');
    }
    const prodSnap = await db.collection('productos').doc(productoId).get();
    if (!prodSnap.exists || prodSnap.data().activo === false || prodSnap.data().publicado === false) {
      throw new HttpsError('not-found', `Producto "${productoId}" no disponible en el catálogo.`);
    }
    const prod = prodSnap.data();
    itemsNormalizados.push({
      productoId,
      productoNombre: prod.nombre,
      marca: prod.marca || '',
      cantidad,
      precioReferencial: Number(prod.precio || 0),
    });
  }

  const solRef = db.collection('solicitudes_producto').doc();
  const solDoc = {
    clienteId: actor.uid,
    clienteNombre: actor.nombre || actor.email || 'Cliente',
    clienteTelefono: actor.telefono || '',
    clienteEmail: actor.email || '',
    sucursalPreferida: String(sucursalPreferida),
    sucursalNombre: sucursal.nombre,
    items: itemsNormalizados,
    estado: 'recibida',
    observaciones: String(observaciones || '').slice(0, 400),
    notaStaff: '',
    atendidaPor: null,
    fechaStr: ahoraBolivia().fecha,
    fechaCreacion: FieldValue.serverTimestamp(),
    actualizadoEn: FieldValue.serverTimestamp(),
  };

  await solRef.set(solDoc);

  await registrarAuditoria({
    accion: 'SOLICITUD_PRODUCTO_CREADA',
    modulo: 'productos',
    entidadId: solRef.id,
    sucursalId: String(sucursalPreferida),
    usuarioId: actor.uid,
    usuarioEmail: actor.email || null,
    usuarioRol: actor.role,
    detalle: { totalItems: itemsNormalizados.length },
  });

  return { id: solRef.id, ...solDoc };
}

async function cambiarEstadoSolicitudCore({ actor, solicitudId, nuevoEstado, notaStaff = '' }) {
  if (!solicitudId || !nuevoEstado) {
    throw new HttpsError('invalid-argument', 'Debes indicar solicitudId y nuevoEstado.');
  }

  const ref = db.collection('solicitudes_producto').doc(String(solicitudId));
  const snap = await ref.get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Solicitud de producto no encontrada.');
  }

  const actual = snap.data();
  if (!puedeOperarSucursal(actor, actual.sucursalPreferida)) {
    throw new HttpsError('permission-denied', 'No tienes permiso para gestionar solicitudes de esta sucursal.');
  }

  if (!esTransicionSolicitudValida(actual.estado, nuevoEstado)) {
    throw new HttpsError(
      'failed-precondition',
      `No se puede cambiar la solicitud de "${actual.estado}" a "${nuevoEstado}".`
    );
  }

  await ref.update({
    estado: nuevoEstado,
    notaStaff: String(notaStaff || actual.notaStaff || '').slice(0, 400),
    atendidaPor: actor.nombre || actor.email || actor.uid,
    actualizadoEn: FieldValue.serverTimestamp(),
  });

  await registrarAuditoria({
    accion: 'SOLICITUD_PRODUCTO_ESTADO',
    modulo: 'productos',
    entidadId: solicitudId,
    sucursalId: actual.sucursalPreferida,
    usuarioId: actor.uid,
    usuarioEmail: actor.email || null,
    usuarioRol: actor.role,
    detalle: { estadoAnterior: actual.estado, estadoNuevo: nuevoEstado },
  });

  return { id: solicitudId, estadoAnterior: actual.estado, estadoNuevo: nuevoEstado };
}

module.exports = {
  crearSolicitudProductoCore,
  cambiarEstadoSolicitudCore,
};
