const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  calcularPorcentajeDescuento,
  resolverServicioParaSucursal,
  clasificarEstadoDiaCalendario,
  esTransicionSolicitudValida,
} = require('../functions/src/lib/domain');

const HORARIO = { apertura: '09:00', cierre: '11:00', dias: [1, 2, 3, 4, 5, 6], slotMin: 60 };
const NOW_REF = new Date('2026-05-07T12:00:00.000Z'); // Jueves 08:00 Bolivia

describe('Lógica pura de promociones, overrides, calendario y solicitudes (domain.js)', () => {
  it('calcula el porcentaje de descuento exacto en servidor y rechaza precios inválidos', () => {
    const r = calcularPorcentajeDescuento(370, 296);
    assert.equal(r.porcentajeDescuento, 20);
    assert.equal(r.ahorroBs, 74);

    assert.throws(() => calcularPorcentajeDescuento(100, 100), /menor al precio habitual/i);
    assert.throws(() => calcularPorcentajeDescuento(100, 120), /menor al precio habitual/i);
    assert.throws(() => calcularPorcentajeDescuento(0, 50), /mayores a Bs 0\.00/i);
  });

  it('resuelve overrides de precio, duración y disponibilidad por sucursal', () => {
    const serv = {
      precio: 150,
      duracionMin: 60,
      activo: true,
      sucursales: ['villa-fatima', 'upea'],
      overridesPorSucursal: {
        upea: { precio: 140, duracionMin: 50, disponible: true },
        ceja: { disponible: false },
      },
    };

    const vf = resolverServicioParaSucursal(serv, 'villa-fatima');
    assert.equal(vf.precio, 150);
    assert.equal(vf.disponible, true);
    assert.equal(vf.variaPorSucursal, false);

    const upea = resolverServicioParaSucursal(serv, 'upea');
    assert.equal(upea.precio, 140);
    assert.equal(upea.duracionMin, 50);
    assert.equal(upea.variaPorSucursal, true);

    const ceja = resolverServicioParaSucursal(serv, 'ceja');
    assert.equal(ceja.disponible, false);
  });

  it('clasifica los 5 estados del calendario (pasado, no_laborable, disponible, parcial, lleno)', () => {
    // Pasado
    assert.equal(
      clasificarEstadoDiaCalendario({ fecha: '2026-05-06', horario: HORARIO, capacidad: 1, duracionMin: 60, now: NOW_REF }).estadoDia,
      'pasado'
    );
    // Domingo no laborable
    assert.equal(
      clasificarEstadoDiaCalendario({ fecha: '2026-05-10', horario: HORARIO, capacidad: 1, duracionMin: 60, now: NOW_REF }).estadoDia,
      'no_laborable'
    );
    // Disponible (0 citas)
    assert.equal(
      clasificarEstadoDiaCalendario({ fecha: '2026-05-08', horario: HORARIO, capacidad: 1, duracionMin: 60, citasExistentes: [], now: NOW_REF }).estadoDia,
      'disponible'
    );
    // Parcial (1 de 2 bloques ocupado)
    assert.equal(
      clasificarEstadoDiaCalendario({
        fecha: '2026-05-08',
        horario: HORARIO,
        capacidad: 1,
        duracionMin: 60,
        citasExistentes: [{ id: 'c1', hora: '09:00', duracionMin: 60, estado: 'confirmada' }],
        now: NOW_REF,
      }).estadoDia,
      'parcial'
    );
    // Lleno (2 de 2 bloques ocupados)
    assert.equal(
      clasificarEstadoDiaCalendario({
        fecha: '2026-05-08',
        horario: HORARIO,
        capacidad: 1,
        duracionMin: 60,
        citasExistentes: [
          { id: 'c1', hora: '09:00', duracionMin: 60, estado: 'confirmada' },
          { id: 'c2', hora: '10:00', duracionMin: 60, estado: 'pendiente' },
        ],
        now: NOW_REF,
      }).estadoDia,
      'lleno'
    );
  });

  it('valida transiciones de los 6 estados de solicitudes de producto', () => {
    assert.equal(esTransicionSolicitudValida('recibida', 'en_revision'), true);
    assert.equal(esTransicionSolicitudValida('lista_para_recoger', 'entregada'), true);
    assert.equal(esTransicionSolicitudValida('entregada', 'cancelada'), false);
    assert.equal(esTransicionSolicitudValida('recibida', 'pagada'), false);
  });
});
