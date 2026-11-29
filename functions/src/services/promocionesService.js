const { HttpsError } = require('firebase-functions/v2/https');
const { db, FieldValue } = require('../lib/firebase');
const { registrarAuditoria } = require('../lib/audit');
const { calcularPorcentajeDescuento } = require('../lib/domain');

/**
 * Promociones globales (SIN sucursales) con porcentaje de descuento calculado
 * exclusivamente en el servidor.
 */
async function guardarPromocionCore({
  actor,
  promocionId = null,
  titulo,
  descripcion,
  precioHabitual,
  precioPromocional,
  vigencia,
  condiciones = '',
  servicioId = null,
  etiqueta = 'Promoción vigente',
  imagen = '/promo_bano_luna_facial.png',
  imagenWebp = '/promo_bano_luna_facial.webp',
  destacada = false,
  activa = true,
}) {
  const tituloLimpio = String(titulo || '').trim();
  const descLimpia = String(descripcion || '').trim();
  const vigLimpia = String(vigencia || '').trim();

  if (tituloLimpio.length < 3 || descLimpia.length < 5 || !vigLimpia) {
    throw new HttpsError('invalid-argument', 'Debes indicar título, descripción y vigencia de la promoción.');
  }

  let calculo;
  try {
    calculo = calcularPorcentajeDescuento(precioHabitual, precioPromocional);
  } catch (err) {
    throw new HttpsError('invalid-argument', err.message);
  }

  const ref = promocionId
    ? db.collection('promociones').doc(String(promocionId))
    : db.collection('promociones').doc();

  const docData = {
    titulo: tituloLimpio,
    descripcion: descLimpia,
    precioHabitual: calculo.precioHabitual,
    precioPromocional: calculo.precioPromocional,
    porcentajeDescuento: calculo.porcentajeDescuento,
    ahorroBs: calculo.ahorroBs,
    vigencia: vigLimpia,
    condiciones: String(condiciones || '').slice(0, 500),
    servicioId: servicioId ? String(servicioId) : null,
    etiqueta: String(etiqueta || 'Promoción vigente').slice(0, 40),
    imagen: String(imagen || '/promo_bano_luna_facial.png'),
    imagenWebp: String(imagenWebp || '/promo_bano_luna_facial.webp'),
    destacada: Boolean(destacada),
    activa: Boolean(activa),
    actualizadoPor: actor.uid,
    actualizadoEn: FieldValue.serverTimestamp(),
  };

  await ref.set(docData, { merge: true });

  await registrarAuditoria({
    accion: promocionId ? 'PROMOCION_ACTUALIZADA' : 'PROMOCION_CREADA',
    modulo: 'promociones',
    entidadId: ref.id,
    usuarioId: actor.uid,
    usuarioEmail: actor.email || null,
    usuarioRol: actor.role,
    detalle: {
      titulo: tituloLimpio,
      precioHabitual: calculo.precioHabitual,
      precioPromocional: calculo.precioPromocional,
      porcentajeDescuento: calculo.porcentajeDescuento,
      activa: Boolean(activa),
    },
  });

  return { id: ref.id, ...docData };
}

module.exports = { guardarPromocionCore };
