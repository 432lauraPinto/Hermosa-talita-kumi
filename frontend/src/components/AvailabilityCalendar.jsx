import React, { useMemo, useState } from 'react';
import { hoyBoliviaStr } from '../utils/format';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const DIAS_CABECERA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function horaAMin(h) {
  const [hh, mm] = String(h || '00:00').split(':').map(Number);
  return hh * 60 + mm;
}

function maxOcupacion(inicio, fin, bloques) {
  const evs = [];
  for (const b of bloques) {
    if (!b.hora) continue;
    const bIni = horaAMin(b.hora);
    const bFin = bIni + (Number(b.duracionMin) || 60);
    const iIni = Math.max(inicio, bIni);
    const iFin = Math.min(fin, bFin);
    if (iIni < iFin) {
      evs.push({ t: iIni, d: 1 });
      evs.push({ t: iFin, d: -1 });
    }
  }
  if (evs.length === 0) return 0;
  evs.sort((a, b) => a.t - b.t || a.d - b.d);
  let cur = 0;
  let max = 0;
  for (const e of evs) {
    cur += e.d;
    if (cur > max) max = cur;
  }
  return max;
}

function estadoDeFecha({ fechaStr, horario, capacidad, duracionMin, bloques, hoyStr }) {
  if (fechaStr < hoyStr) return 'pasado';

  const [y, m, d] = fechaStr.split('-').map(Number);
  const [hy, hm, hd] = hoyStr.split('-').map(Number);
  const diffDias = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(hy, hm - 1, hd)) / 86400000);
  if (diffDias > 60) return 'no_laborable';

  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const diasHabiles = Array.isArray(horario?.dias) ? horario.dias : [1, 2, 3, 4, 5, 6];
  const cerrados = Array.isArray(horario?.diasCerrados) ? horario.diasCerrados : [];
  if (!diasHabiles.includes(dow) || cerrados.includes(fechaStr)) return 'no_laborable';

  const apertura = horaAMin(horario?.apertura || '08:30');
  const cierre = horaAMin(horario?.cierre || '19:30');
  const slotMin = Number(horario?.slotMin) > 0 ? Number(horario.slotMin) : 30;
  const dur = Number(duracionMin) > 0 ? Number(duracionMin) : 60;
  const cap = Number(capacidad) > 0 ? Number(capacidad) : 2;

  // Minuto actual en Bolivia si es hoy
  const bo = new Date(Date.now() - 4 * 60 * 60 * 1000);
  const ahoraMin = bo.getUTCHours() * 60 + bo.getUTCMinutes();
  const esHoy = fechaStr === hoyStr;

  let futuros = 0;
  let libres = 0;
  let conOcupacion = false;

  for (let t = apertura; t + dur <= cierre; t += slotMin) {
    if (esHoy && t <= ahoraMin) continue;
    futuros++;
    const oc = maxOcupacion(t, t + dur, bloques);
    if (oc > 0) conOcupacion = true;
    if (oc < cap) libres++;
  }

  if (futuros === 0 || libres === 0) return 'lleno';
  if (conOcupacion) return 'parcial';
  return 'disponible';
}

const ESTILO_ESTADO = {
  disponible: { bg: '#E8F8F0', border: '#9ADBB9', color: '#156E42', selectable: true, label: 'Disponible' },
  parcial: { bg: '#FFF8E6', border: '#E5C37A', color: '#8C6406', selectable: true, label: 'Horarios limitados' },
  lleno: { bg: '#FEECEB', border: '#FCA8A6', color: '#B52825', selectable: false, label: 'Sin cupo' },
  no_laborable: { bg: '#F2EEF0', border: '#E2D8DD', color: '#8A7881', selectable: false, label: 'No laborable' },
  pasado: { bg: '#FAF7F8', border: '#EFE8EC', color: '#B8ABB2', selectable: false, label: 'Pasado' },
};

/**
 * Calendario visual mensual de disponibilidad (Módulo 11):
 * Diferencia los 5 estados: disponible, parcialmente ocupado, completamente ocupado, no laborable y pasado.
 */
export default function AvailabilityCalendar({
  fechaSeleccionada,
  onSelectFecha,
  horario,
  capacidad = 2,
  duracionMin = 60,
  ocupacionPorFecha = {},
}) {
  const hoyStr = hoyBoliviaStr();
  const [initY, initM] = (fechaSeleccionada || hoyStr).split('-').map(Number);
  const [anio, setAnio] = useState(initY);
  const [mes, setMes] = useState(initM - 1); // 0..11

  const celdas = useMemo(() => {
    const primerDia = new Date(Date.UTC(anio, mes, 1));
    // Lunes=0 .. Domingo=6
    const offset = (primerDia.getUTCDay() + 6) % 7;
    const diasEnMes = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();

    const arr = [];
    for (let i = 0; i < offset; i++) arr.push(null);
    for (let d = 1; d <= diasEnMes; d++) {
      const fechaStr = `${anio}-${pad2(mes + 1)}-${pad2(d)}`;
      const bloques = ocupacionPorFecha[fechaStr]?.bloques || [];
      const estado = estadoDeFecha({ fechaStr, horario, capacidad, duracionMin, bloques, hoyStr });
      arr.push({ dia: d, fechaStr, estado });
    }
    return arr;
  }, [anio, mes, horario, capacidad, duracionMin, ocupacionPorFecha, hoyStr]);

  function cambiarMes(delta) {
    let nextM = mes + delta;
    let nextY = anio;
    if (nextM < 0) {
      nextM = 11;
      nextY--;
    } else if (nextM > 11) {
      nextM = 0;
      nextY++;
    }
    setMes(nextM);
    setAnio(nextY);
  }

  return (
    <div
      style={{
        backgroundColor: '#FFFFFF',
        border: '1.5px solid #F6C6D3',
        borderRadius: '18px',
        padding: '1.15rem',
      }}
    >
      {/* Encabezado mes */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
        <button
          type="button"
          onClick={() => cambiarMes(-1)}
          aria-label="Mes anterior"
          style={{ padding: '0.35rem 0.6rem', borderRadius: '10px', border: '1px solid #E5B9C7', color: '#9F3E5E' }}
        >
          <ChevronLeft size={18} />
        </button>
        <div style={{ fontFamily: "'Playfair Display', serif", fontWeight: 800, fontSize: '1.1rem', color: '#2C1622' }}>
          {MESES[mes]} {anio}
        </div>
        <button
          type="button"
          onClick={() => cambiarMes(1)}
          aria-label="Mes siguiente"
          style={{ padding: '0.35rem 0.6rem', borderRadius: '10px', border: '1px solid #E5B9C7', color: '#9F3E5E' }}
        >
          <ChevronRight size={18} />
        </button>
      </div>

      {/* Cabecera días */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.35rem', textAlign: 'center', marginBottom: '0.4rem' }}>
        {DIAS_CABECERA.map((d) => (
          <div key={d} style={{ fontSize: '0.74rem', fontWeight: 800, color: '#6C525F' }}>
            {d}
          </div>
        ))}
      </div>

      {/* Celdas de días */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.35rem' }}>
        {celdas.map((celda, idx) => {
          if (!celda) return <div key={`empty-${idx}`} />;
          const est = ESTILO_ESTADO[celda.estado];
          const seleccionada = fechaSeleccionada === celda.fechaStr;

          return (
            <button
              key={celda.fechaStr}
              type="button"
              disabled={!est.selectable}
              onClick={() => est.selectable && onSelectFecha(celda.fechaStr)}
              title={`${celda.fechaStr}: ${est.label}`}
              style={{
                padding: '0.5rem 0.25rem',
                borderRadius: '10px',
                border: seleccionada ? '2.5px solid #9F3E5E' : `1.5px solid ${est.border}`,
                backgroundColor: seleccionada ? '#C46A86' : est.bg,
                color: seleccionada ? '#FFFFFF' : est.color,
                fontWeight: seleccionada ? 800 : 700,
                fontSize: '0.86rem',
                cursor: est.selectable ? 'pointer' : 'not-allowed',
              }}
            >
              {celda.dia}
            </button>
          );
        })}
      </div>

      {/* Leyenda clara de los 5 estados */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', marginTop: '0.9rem', paddingTop: '0.75rem', borderTop: '1px solid #FDF1F4', fontSize: '0.74rem' }}>
        {Object.entries(ESTILO_ESTADO).map(([key, cfg]) => (
          <span key={key} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: '#4A3B43' }}>
            <span style={{ width: '12px', height: '12px', borderRadius: '4px', backgroundColor: cfg.bg, border: `1.5px solid ${cfg.border}`, display: 'inline-block' }} />
            {cfg.label}
          </span>
        ))}
      </div>
    </div>
  );
}
