/**
 * Lógica pura de dominio para:
 * - Promociones globales (porcentaje calculado en servidor, jamás manual)
 * - Overrides de servicios por sucursal
 * - Estados de calendario mensual (disponible, parcial, lleno, no_laborable, pasado)
 * - Solicitudes de productos (estados válidos y transiciones, sin compra web ni descuento de stock)
 */

const { aCentavos, deCentavos } = require('./money');
const { generarSlotsDisponibles, validarFechaReserva } = require('./slots');

const ESTADOS_SOLICITUD_PRODUCTO = [
  'recibida',
  'en_revision',
  'confirmada',
  'lista_para_recoger',
  'entregada',
  'cancelada',
];

const TRANSICIONES_SOLICITUD = {
  recibida: ['en_revision', 'confirmada', 'cancelada'],
  en_revision: ['confirmada', 'lista_para_recoger', 'cancelada'],
  confirmada: ['lista_para_recoger', 'entregada', 'cancelada'],
  lista_para_recoger: ['entregada', 'cancelada'],
  entregada: [],
  cancelada: [],
};

/**
 * Calcula el porcentaje de descuento exacto en el servidor.
 */
function calcularPorcentajeDescuento(precioHabitual, precioPromocional) {
  const habC = aCentavos(precioHabitual);
  const proC = aCentavos(precioPromocional);

  if (habC <= 0 || proC <= 0) {
    throw new Error('Tanto el precio habitual como el precio promocional deben ser mayores a Bs 0.00.');
  }
  if (proC >= habC) {
    throw new Error('El precio promocional debe ser menor al precio habitual.');
  }

  const porcentaje = Math.round(((habC - proC) / habC) * 100);
  return {
    precioHabitual: deCentavos(habC),
    precioPromocional: deCentavos(proC),
    ahorroBs: deCentavos(habC - proC),
    porcentajeDescuento: Math.max(1, Math.min(99, porcentaje)),
  };
}

/**
 * Resuelve precio, duración y disponibilidad efectivos de un servicio para una sucursal dada.
 */
function resolverServicioParaSucursal(servicio, sucursalId = null) {
  const basePrecio = Number(servicio.precio || 0);
  const baseDur = Number(servicio.duracionMin || 60);
  const sucursalesList = Array.isArray(servicio.sucursales) ? servicio.sucursales : [];

  if (!sucursalId) {
    return {
      precio: basePrecio,
      duracionMin: baseDur,
      disponible: servicio.activo !== false,
      variaPorSucursal: Boolean(
        servicio.overridesPorSucursal && Object.keys(servicio.overridesPorSucursal).length > 0
      ),
    };
  }

  const ov = servicio.overridesPorSucursal?.[sucursalId] || null;
  const habilitadoEnLista = sucursalesList.length === 0 || sucursalesList.includes(sucursalId);
  const disponible =
    servicio.activo !== false &&
    (ov && typeof ov.disponible === 'boolean' ? ov.disponible : habilitadoEnLista);

  const precio = ov && Number(ov.precio) > 0 ? Number(ov.precio) : basePrecio;
  const duracionMin = ov && Number(ov.duracionMin) > 0 ? Number(ov.duracionMin) : baseDur;

  return {
    precio,
    duracionMin,
    disponible,
    variaPorSucursal: precio !== basePrecio || duracionMin !== baseDur,
  };
}

/**
 * Clasifica un día AAAA-MM-DD para el calendario visual del cliente:
 * 'pasado' | 'no_laborable' | 'lleno' | 'parcial' | 'disponible'
 */
function clasificarEstadoDiaCalendario({
  fecha,
  horario,
  capacidad = 2,
  duracionMin = 60,
  citasExistentes = [],
  now = new Date(),
}) {
  const valid = validarFechaReserva(fecha, horario, now);
  if (!valid.valido) {
    if (valid.codigo === 'FECHA_PASADA') return { estadoDia: 'pasado', slotsLibres: 0, totalSlots: 0 };
    return { estadoDia: 'no_laborable', slotsLibres: 0, totalSlots: 0 };
  }

  const res = generarSlotsDisponibles({
    fecha,
    horario,
    capacidad,
    duracionMin,
    citasExistentes,
    now,
  });

  const slotsFuturos = res.slots.filter((s) => !s.pasado);
  const slotsLibres = slotsFuturos.filter((s) => s.disponible).length;
  const algunoOcupado = slotsFuturos.some((s) => s.ocupados > 0);

  if (slotsFuturos.length === 0 || slotsLibres === 0) {
    return { estadoDia: 'lleno', slotsLibres: 0, totalSlots: slotsFuturos.length };
  }
  if (algunoOcupado) {
    return { estadoDia: 'parcial', slotsLibres, totalSlots: slotsFuturos.length };
  }
  return { estadoDia: 'disponible', slotsLibres, totalSlots: slotsFuturos.length };
}

function esTransicionSolicitudValida(estadoActual, estadoNuevo) {
  if (!ESTADOS_SOLICITUD_PRODUCTO.includes(estadoNuevo)) return false;
  const permitidos = TRANSICIONES_SOLICITUD[estadoActual] || [];
  return permitidos.includes(estadoNuevo);
}

module.exports = {
  ESTADOS_SOLICITUD_PRODUCTO,
  TRANSICIONES_SOLICITUD,
  calcularPorcentajeDescuento,
  resolverServicioParaSucursal,
  clasificarEstadoDiaCalendario,
  esTransicionSolicitudValida,
};
