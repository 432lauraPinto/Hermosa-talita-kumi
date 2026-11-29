import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db, callFn } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useBranch } from '../context/BranchContext';
import { extraerMensajeError, formatBs, formatFecha, hoyBoliviaStr } from '../utils/format';
import AvailabilityCalendar from '../components/AvailabilityCalendar';
import { Calendar, Clock, CheckCircle2, MapPin, Sparkles, AlertCircle, Lock } from 'lucide-react';

function resolverEfectivo(serv, sucursalId) {
  if (!serv) return { precio: 0, duracionMin: 60, disponible: false };
  const ov = serv.overridesPorSucursal?.[sucursalId] || null;
  const listaSuc = Array.isArray(serv.sucursales) ? serv.sucursales : [];
  const habilitado = listaSuc.length === 0 || listaSuc.includes(sucursalId);
  const disponible = serv.activo !== false && (ov && typeof ov.disponible === 'boolean' ? ov.disponible : habilitado);
  return {
    precio: ov && Number(ov.precio) > 0 ? Number(ov.precio) : Number(serv.precio || 0),
    duracionMin: ov && Number(ov.duracionMin) > 0 ? Number(ov.duracionMin) : Number(serv.duracionMin || 60),
    disponible,
  };
}

export default function BookingPage() {
  const { user, loading: authLoading, mfaPending } = useAuth();
  const { sucursalesActivas } = useBranch();
  const [params] = useSearchParams();
  const promoIdParam = params.get('promoId') || null;

  const [servicios, setServicios] = useState([]);
  const [promocion, setPromocion] = useState(null);
  const [ocupacionPorFecha, setOcupacionPorFecha] = useState({});

  const [sucursalId, setSucursalId] = useState(
    params.get('sucursalId') || user?.sucursalPreferida || 'villa-fatima'
  );
  const [servicioId, setServicioId] = useState(params.get('servicioId') || '');
  const [fecha, setFecha] = useState(hoyBoliviaStr());
  const [horaSeleccionada, setHoraSeleccionada] = useState('');
  const [notas, setNotas] = useState('');

  const [dispData, setDispData] = useState(null);
  const [cargandoSlots, setCargandoSlots] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState('');
  const [exito, setExito] = useState(null);

  useEffect(() => {
    if (!params.get('sucursalId') && user?.sucursalPreferida) {
      setSucursalId(user.sucursalPreferida);
    }
  }, [params, user?.sucursalPreferida]);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'servicios'), (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((s) => s.activo !== false)
        .sort((a, b) => a.nombre.localeCompare(b.nombre));
      setServicios(items);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!promoIdParam) {
      setPromocion(null);
      return;
    }
    const unsub = onSnapshot(doc(db, 'promociones', promoIdParam), (snap) => {
      if (snap.exists() && snap.data().activa !== false) {
        setPromocion({ id: snap.id, ...snap.data() });
      } else {
        setPromocion(null);
      }
    });
    return () => unsub();
  }, [promoIdParam]);

  // Suscripción en tiempo real a `ocupacion` de la sucursal (exige sesión, cero datos personales)
  useEffect(() => {
    if (!user || mfaPending || !sucursalId) {
      setOcupacionPorFecha({});
      return;
    }
    const q = query(collection(db, 'ocupacion'), where('sucursalId', '==', sucursalId));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const mapa = {};
        snap.docs.forEach((d) => {
          const data = d.data();
          if (data.fecha) mapa[data.fecha] = data;
        });
        setOcupacionPorFecha(mapa);
      },
      (err) => {
        console.warn('[BookingPage] Error leyendo ocupación:', err.message);
      }
    );
    return () => unsub();
  }, [user, mfaPending, sucursalId]);

  const serviciosDisponibles = useMemo(() => {
    return servicios.filter((s) => resolverEfectivo(s, sucursalId).disponible);
  }, [servicios, sucursalId]);

  useEffect(() => {
    if (serviciosDisponibles.length > 0 && !serviciosDisponibles.some((s) => s.id === servicioId)) {
      setServicioId(serviciosDisponibles[0].id);
    }
  }, [serviciosDisponibles, servicioId]);

  const servicioActual = servicios.find((s) => s.id === servicioId);
  const efectivoServicio = resolverEfectivo(servicioActual, sucursalId);
  const sucursalActual = sucursalesActivas.find((s) => s.id === sucursalId);
  const precioMostrar = promocion?.precioPromocional ? promocion.precioPromocional : efectivoServicio.precio;

  const ocupacionDiaActual = ocupacionPorFecha[fecha];

  async function cargarDisponibilidad() {
    if (!user || !sucursalId || !servicioId || !fecha) return;
    setCargandoSlots(true);
    setError('');
    try {
      const data = await callFn('disponibilidad', { sucursalId, servicioId, fecha });
      setDispData(data);
      // Si el horario seleccionado acaba de ser ocupado en tiempo real por otro cliente, limpiarlo
      if (horaSeleccionada) {
        const stillFree = data?.slots?.some((s) => s.hora === horaSeleccionada && s.disponible);
        if (!stillFree) setHoraSeleccionada('');
      }
    } catch (err) {
      setDispData(null);
      setError(extraerMensajeError(err));
    } finally {
      setCargandoSlots(false);
    }
  }

  // Se recarga automáticamente al cambiar fecha/servicio/sucursal O ante cambios en tiempo real en `ocupacion`
  useEffect(() => {
    cargarDisponibilidad();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, sucursalId, servicioId, fecha, ocupacionDiaActual]);

  // Respaldo de consulta periódica cada 60 s
  useEffect(() => {
    if (!user) return;
    const t = setInterval(() => {
      cargarDisponibilidad();
    }, 60000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, sucursalId, servicioId, fecha]);

  async function confirmarReserva(e) {
    e.preventDefault();
    if (!user || !horaSeleccionada) return;

    setConfirmando(true);
    setError('');
    try {
      const cita = await callFn('crearCita', {
        sucursalId,
        servicioId,
        fecha,
        hora: horaSeleccionada,
        canal: 'web',
        notas,
        promocionId: promocion?.id || null,
      });
      setExito(cita);
    } catch (err) {
      setError(extraerMensajeError(err));
      await cargarDisponibilidad();
    } finally {
      setConfirmando(false);
    }
  }

  if (authLoading) {
    return <div style={{ padding: '4rem 1.5rem', textAlign: 'center', color: '#6C525F' }}>Cargando agenda...</div>;
  }

  // La ocupación y el calendario en tiempo real exigen sesión iniciada (Módulo 11)
  if (!user) {
    return (
      <div className="container" style={{ padding: '3.5rem 1.5rem', maxWidth: '580px' }}>
        <div className="card-elegant" style={{ padding: '2.4rem', textAlign: 'center' }}>
          <Lock size={44} color="#C46A86" style={{ marginBottom: '0.8rem' }} />
          <h1 style={{ fontSize: '1.9rem', color: '#C46A86', marginBottom: '0.6rem' }}>
            Inicia sesión para agendar tu cita
          </h1>
          <p style={{ color: '#5A4550', marginBottom: '1.5rem', lineHeight: 1.6 }}>
            Para consultar el calendario de ocupación en tiempo real y reservar tu horario en cualquiera de nuestras
            sucursales, ingresa con tu cuenta o regístrate en segundos.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
            <Link to="/login" state={{ from: `/reservar${window.location.search}` }} className="btn-primary">
              Iniciar sesión
            </Link>
            <Link to="/registro" className="btn-secondary">
              Crear cuenta
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (mfaPending) {
    return <Navigate to="/verificar-2fa" state={{ from: `/reservar${window.location.search}` }} replace />;
  }

  if (exito) {
    return (
      <div className="container" style={{ padding: '3rem 1.5rem', maxWidth: '620px' }}>
        <div className="card-elegant card-gold-border" style={{ padding: '2.4rem', textAlign: 'center' }}>
          <CheckCircle2 size={54} color="#156E42" style={{ marginBottom: '0.8rem' }} />
          <h1 style={{ color: '#C46A86', marginBottom: '0.5rem' }}>¡Cita reservada con éxito!</h1>
          <p style={{ color: '#6C525F', marginBottom: '1.5rem' }}>
            Tu horario quedó registrado en la agenda y el personal de la sucursal recibió el aviso.
          </p>

          <div
            style={{
              backgroundColor: '#FFF9F6',
              borderRadius: '14px',
              padding: '1.2rem',
              border: '1px solid #F6C6D3',
              textAlign: 'left',
              marginBottom: '1.5rem',
              display: 'grid',
              gap: '0.45rem',
              fontSize: '0.93rem',
            }}
          >
            <div><strong>Sucursal:</strong> {exito.sucursalNombre}</div>
            <div><strong>Servicio:</strong> {exito.servicioNombre}</div>
            <div><strong>Fecha:</strong> {formatFecha(exito.fecha)}</div>
            <div><strong>Horario:</strong> {exito.hora} – {exito.horaFin} ({exito.duracionMin} min)</div>
            <div><strong>Precio aplicado:</strong> {formatBs(exito.precio)}</div>
            <div><strong>Estado:</strong> <span className="badge badge-warning">Pendiente</span></div>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/mis-citas" className="btn-primary">Ver mis citas</Link>
            <button type="button" onClick={() => { setExito(null); cargarDisponibilidad(); }} className="btn-secondary">
              Agendar otra cita
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container" style={{ padding: '2.5rem 1.5rem', maxWidth: '1040px' }}>
      <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
        <span className="badge badge-mauve"><Sparkles size={13} /> Disponibilidad en tiempo real</span>
        <h1 style={{ fontSize: '2.2rem', color: '#C46A86', marginTop: '0.4rem' }}>Agendar Cita</h1>
        <p style={{ color: '#6C525F' }}>
          Elige sucursal, servicio, un día disponible en el calendario y tu horario libre. La agenda se actualiza en
          vivo sin recargar.
        </p>
      </div>

      {promocion && (
        <div className="card-elegant" style={{ padding: '0.9rem 1.25rem', marginBottom: '1.25rem', borderColor: '#B8860B', backgroundColor: '#FFFDF5' }}>
          <strong style={{ color: '#926A08' }}>Promoción seleccionada:</strong> {promocion.titulo} —{' '}
          <strong style={{ color: '#C46A86' }}>{formatBs(promocion.precioPromocional)}</strong> (-{promocion.porcentajeDescuento}%)
        </div>
      )}

      {error && (
        <div className="badge badge-danger" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.85rem 1rem', borderRadius: '12px', marginBottom: '1.25rem' }}>
          <AlertCircle size={18} /> {error}
        </div>
      )}

      <form onSubmit={confirmarReserva} className="card-elegant" style={{ padding: '1.75rem', display: 'grid', gap: '1.5rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.86rem', fontWeight: 700, marginBottom: '0.35rem' }}>
              <MapPin size={14} style={{ verticalAlign: 'middle' }} /> 1. Sucursal
            </label>
            <select className="form-control" value={sucursalId} onChange={(e) => setSucursalId(e.target.value)}>
              {sucursalesActivas.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre} ({s.ciudad})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.86rem', fontWeight: 700, marginBottom: '0.35rem' }}>
              2. Servicio
            </label>
            <select className="form-control" value={servicioId} onChange={(e) => setServicioId(e.target.value)}>
              {serviciosDisponibles.map((s) => {
                const ef = resolverEfectivo(s, sucursalId);
                return (
                  <option key={s.id} value={s.id}>
                    {s.nombre} — {formatBs(ef.precio)} ({ef.duracionMin} min)
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {/* Calendario visual + horarios del día */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem', alignItems: 'start' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: 800, marginBottom: '0.55rem' }}>
              <Calendar size={15} style={{ verticalAlign: 'middle' }} /> 3. Selecciona una fecha disponible
            </label>
            <AvailabilityCalendar
              fechaSeleccionada={fecha}
              onSelectFecha={(f) => {
                setFecha(f);
                setHoraSeleccionada('');
              }}
              horario={sucursalActual?.horario}
              capacidad={sucursalActual?.capacidad || 2}
              duracionMin={efectivoServicio.duracionMin}
              ocupacionPorFecha={ocupacionPorFecha}
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.55rem', flexWrap: 'wrap', gap: '0.4rem' }}>
              <label style={{ fontSize: '0.9rem', fontWeight: 800 }}>
                <Clock size={15} style={{ verticalAlign: 'middle' }} /> 4. Horarios para el {formatFecha(fecha)}
              </label>
              <span style={{ fontSize: '0.78rem', color: '#6C525F' }}>
                Capacidad: {sucursalActual?.capacidad || 2} turnos simultáneos
              </span>
            </div>

            {cargandoSlots ? (
              <div style={{ padding: '1.5rem', textAlign: 'center', color: '#6C525F' }}>Actualizando disponibilidad...</div>
            ) : dispData && !dispData.valido ? (
              <div className="badge badge-warning" style={{ display: 'block', padding: '0.9rem 1rem', borderRadius: '12px' }}>
                {dispData.motivo}
              </div>
            ) : dispData?.slots?.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(105px, 1fr))', gap: '0.55rem' }}>
                {dispData.slots.map((slot) => {
                  const selected = horaSeleccionada === slot.hora;
                  return (
                    <button
                      key={slot.hora}
                      type="button"
                      disabled={!slot.disponible}
                      onClick={() => setHoraSeleccionada(slot.hora)}
                      style={{
                        padding: '0.6rem 0.45rem',
                        borderRadius: '12px',
                        border: selected
                          ? '2px solid #9F3E5E'
                          : slot.disponible
                          ? '1.5px solid #9ADBB9'
                          : '1px solid #FCA8A6',
                        backgroundColor: selected
                          ? '#C46A86'
                          : slot.disponible
                          ? '#FFFFFF'
                          : '#FEECEB',
                        color: selected ? '#FFFFFF' : slot.disponible ? '#2C1622' : '#B52825',
                        cursor: slot.disponible ? 'pointer' : 'not-allowed',
                        fontWeight: 700,
                        fontSize: '0.88rem',
                      }}
                    >
                      <div>{slot.hora}</div>
                      <div style={{ fontSize: '0.7rem', opacity: 0.9 }}>
                        {slot.disponible ? 'Disponible' : slot.pasado ? 'Pasado' : 'Ocupado'}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div style={{ padding: '1rem', color: '#6C525F' }}>Selecciona un día disponible en el calendario.</div>
            )}
          </div>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.86rem', fontWeight: 700, marginBottom: '0.35rem' }}>
            Observaciones opcionales
          </label>
          <textarea
            rows={2}
            className="form-control"
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            placeholder="Preferencias o comentarios para tu visita..."
          />
        </div>

        <div
          style={{
            backgroundColor: '#FFF9F6',
            border: '1.5px solid #F6C6D3',
            borderRadius: '14px',
            padding: '1rem 1.25rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div>
            <div style={{ fontSize: '0.82rem', color: '#6C525F' }}>Resumen de reserva</div>
            <div style={{ fontWeight: 800, color: '#2C1622' }}>
              {servicioActual?.nombre || '—'} • {sucursalActual?.nombre || '—'}
            </div>
            <div style={{ fontSize: '0.88rem', color: '#9F3E5E', fontWeight: 700 }}>
              {formatFecha(fecha)} {horaSeleccionada ? `a las ${horaSeleccionada}` : '(elige un horario)'} — {formatBs(precioMostrar)}
            </div>
          </div>

          <button type="submit" disabled={confirmando || !horaSeleccionada} className="btn-primary">
            {confirmando ? 'Confirmando...' : 'Confirmar reserva'}
          </button>
        </div>
      </form>
    </div>
  );
}
