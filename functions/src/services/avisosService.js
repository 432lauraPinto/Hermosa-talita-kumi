const { HttpsError } = require('firebase-functions/v2/https');
const { db, FieldValue } = require('../lib/firebase');
const { formatearFechaBO } = require('../lib/time');

/**
 * Genera avisos persistentes para el administrador general y los encargados activos
 * de la sucursal correspondiente, únicamente cuando una reserva fue guardada con éxito.
 */
async function generarAvisosNuevaReserva({
  reservaId,
  sucursalId,
  sucursalNombre,
  servicioNombre,
  fecha,
  hora,
  estado,
  clienteNombre,
}) {
  const usersSnap = await db.collection('users').where('activo', '==', true).get();
  const destinatarios = usersSnap.docs
    .map((d) => ({ uid: d.id, ...d.data() }))
    .filter(
      (u) =>
        u.role === 'admin' ||
        (u.role === 'encargado' && Array.isArray(u.sucursales) && u.sucursales.includes(sucursalId))
    );

  if (destinatarios.length === 0) return 0;

  const fechaBO = formatearFechaBO(fecha);
  const mensaje = `Nueva reserva (${estado}) en ${sucursalNombre}: ${clienteNombre} — ${servicioNombre}, ${fechaBO} a las ${hora}.`;

  const batch = db.batch();
  for (const dest of destinatarios) {
    const ref = db.collection('avisos').doc();
    batch.set(ref, {
      reservaId,
      sucursalId,
      sucursalNombre,
      destinatarioUid: dest.uid,
      tipo: 'NUEVA_RESERVA',
      estadoReserva: estado,
      mensaje,
      leido: false,
      creadoEn: FieldValue.serverTimestamp(),
    });
  }
  await batch.commit();
  return destinatarios.length;
}

async function marcarAvisoLeidoCore({ actor, avisoId }) {
  if (!avisoId) {
    throw new HttpsError('invalid-argument', 'Debes indicar avisoId.');
  }
  const ref = db.collection('avisos').doc(avisoId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Aviso no encontrado.');
  }
  if (snap.data().destinatarioUid !== actor.uid) {
    throw new HttpsError('permission-denied', 'Solo puedes marcar como leídos tus propios avisos.');
  }
  await ref.update({ leido: true, leidoEn: FieldValue.serverTimestamp() });
  return { id: avisoId, leido: true };
}

async function marcarTodosAvisosLeidosCore({ actor }) {
  const snap = await db
    .collection('avisos')
    .where('destinatarioUid', '==', actor.uid)
    .where('leido', '==', false)
    .get();

  if (snap.empty) return { actualizados: 0 };

  const batch = db.batch();
  snap.docs.forEach((d) => {
    batch.update(d.ref, { leido: true, leidoEn: FieldValue.serverTimestamp() });
  });
  await batch.commit();
  return { actualizados: snap.size };
}

module.exports = {
  generarAvisosNuevaReserva,
  marcarAvisoLeidoCore,
  marcarTodosAvisosLeidosCore,
};
