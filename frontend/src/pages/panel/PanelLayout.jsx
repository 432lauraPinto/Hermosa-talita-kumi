import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useBranch } from '../../context/BranchContext';
import { extraerMensajeError } from '../../utils/format';
import { prepararAudioEnInteraccion, reproducirAvisoSonoro } from '../../utils/soundAlert';
import {
  LayoutDashboard,
  Calendar,
  Package,
  CreditCard,
  BookOpen,
  Users,
  ShieldCheck,
  MapPin,
  ClipboardList,
} from 'lucide-react';

/**
 * Panel de gestión para Encargado y Administrador General.
 * - Escucha `avisos` en tiempo real filtrando por las sucursales autorizadas del encargado
 *   (cumpliendo estrictamente `firestore.rules`) y reproduce sonido breve una sola vez ante cada aviso NUEVO.
 * - Respeta estrictamente la decisión de la propietaria: CERO íconos de campana, parlante ni sonido.
 */
export default function PanelLayout() {
  const { user, isAdmin, isEncargado } = useAuth();
  const { sucursalesStaff, sucursalActivaId, setSucursalActivaId, loadingBranches } = useBranch();

  const [avisos, setAvisos] = useState([]);
  const [avisosError, setAvisosError] = useState('');
  const [alertaSonora, setAlertaSonora] = useState(true);
  const [audioBloqueado, setAudioBloqueado] = useState(false);

  const initialLoadedRef = useRef(false);
  const seenIdsRef = useRef(new Set());
  const alertaSonoraRef = useRef(true);

  const sucursalesKey = useMemo(
    () => (Array.isArray(user?.sucursales) ? [...user.sucursales].sort().join(',') : ''),
    [user?.sucursales]
  );

  useEffect(() => {
    alertaSonoraRef.current = alertaSonora;
  }, [alertaSonora]);

  // Desbloquear AudioContext en la primera interacción dentro del panel
  useEffect(() => {
    const unlock = () => {
      prepararAudioEnInteraccion();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Preferencias de sonido del usuario
  useEffect(() => {
    if (!user?.uid) return;
    const unsub = onSnapshot(
      doc(db, 'preferencias_usuario', user.uid),
      (snap) => {
        if (snap.exists() && typeof snap.data().alertaSonoraReservas === 'boolean') {
          setAlertaSonora(snap.data().alertaSonoraReservas);
        } else {
          setAlertaSonora(true);
        }
      },
      (err) => {
        console.warn('[PanelLayout] Error leyendo preferencias de sonido:', err.message);
      }
    );
    return () => unsub();
  }, [user?.uid]);

  // Escucha en tiempo real de avisos del destinatario autenticado (acotada por sede para encargados)
  useEffect(() => {
    if (!user?.uid || (!isAdmin && !isEncargado)) return;

    const asignadas = sucursalesKey ? sucursalesKey.split(',').filter(Boolean) : [];
    if (isEncargado && asignadas.length === 0) {
      return;
    }

    initialLoadedRef.current = false;
    seenIdsRef.current = new Set();

    const constraints = [where('destinatarioUid', '==', user.uid)];
    if (isEncargado) {
      if (asignadas.length === 1) {
        constraints.push(where('sucursalId', '==', asignadas[0]));
      } else {
        constraints.push(where('sucursalId', 'in', asignadas.slice(0, 10)));
      }
    }

    const q = query(collection(db, 'avisos'), ...constraints);
    const unsub = onSnapshot(
      q,
      async (snap) => {
        setAvisosError('');
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.creadoEn?.toMillis?.() || 0) - (a.creadoEn?.toMillis?.() || 0));

        if (!initialLoadedRef.current) {
          // En la carga inicial solo registramos los avisos existentes sin emitir sonido
          list.forEach((a) => seenIdsRef.current.add(a.id));
          initialLoadedRef.current = true;
        } else {
          const nuevos = list.filter((a) => !seenIdsRef.current.has(a.id) && !a.leido);
          nuevos.forEach((a) => seenIdsRef.current.add(a.id));
          if (nuevos.length > 0 && alertaSonoraRef.current) {
            const res = await reproducirAvisoSonoro();
            if (res.bloqueadoPorNavegador) setAudioBloqueado(true);
          }
        }

        setAvisos(list);
      },
      (err) => {
        console.warn('[PanelLayout] Error escuchando avisos:', err.message);
        setAvisosError(extraerMensajeError(err));
      }
    );

    return () => unsub();
  }, [user?.uid, isAdmin, isEncargado, sucursalesKey]);

  const noLeidos = avisos.filter((a) => !a.leido).length;
  const sinSucursales = isEncargado && !loadingBranches && sucursalesStaff.length === 0;

  const tabStyle = ({ isActive }) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.45rem',
    padding: '0.58rem 0.95rem',
    borderRadius: '12px',
    fontWeight: isActive ? 800 : 600,
    fontSize: '0.86rem',
    color: isActive ? '#FFFFFF' : '#4A3B43',
    backgroundColor: isActive ? '#C46A86' : '#FFFFFF',
    border: isActive ? '1.5px solid #9F3E5E' : '1.5px solid #F6C6D3',
  });

  return (
    <div className="container" style={{ padding: '2rem 1.5rem' }}>
      <div
        className="card-elegant"
        style={{
          padding: '1.25rem 1.5rem',
          marginBottom: '1.25rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <span className="badge badge-gold">
            {isAdmin ? 'Administrador General (4 sucursales)' : 'Encargado de Sucursal'}
          </span>
          <h1 style={{ fontSize: '1.65rem', color: '#C46A86', marginTop: '0.35rem' }}>
            Panel de Gestión — {user?.nombre}
          </h1>
        </div>

        <div style={{ minWidth: '240px' }}>
          <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#6C525F', marginBottom: '0.3rem' }}>
            <MapPin size={13} style={{ verticalAlign: 'middle' }} /> Sucursal de trabajo activa
          </label>
          <select
            className="form-control"
            value={sucursalActivaId}
            disabled={sucursalesStaff.length === 0}
            onChange={(e) => setSucursalActivaId(e.target.value)}
            style={{ padding: '0.55rem 0.85rem' }}
          >
            {sucursalesStaff.length === 0 ? (
              <option value="">Sin sucursales asignadas</option>
            ) : (
              sucursalesStaff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre} ({s.ciudad})
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {sinSucursales && (
        <div
          className="badge badge-warning"
          style={{ display: 'block', padding: '0.9rem 1.1rem', borderRadius: '12px', marginBottom: '1.2rem' }}
        >
          Tu cuenta de encargado aún no tiene ninguna sucursal asignada. Solicita al Administrador General que te asigne
          una sucursal en el módulo de Usuarios.
        </div>
      )}

      {/* Sub-navegación — Sección «Avisos» y «Configuración» en texto puro, SIN íconos de campana/sonido */}
      <nav style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1.5rem' }}>
        <NavLink to="/panel" end style={tabStyle}>
          <LayoutDashboard size={15} /> Dashboard
        </NavLink>
        <NavLink to="/panel/agenda" style={tabStyle}>
          <Calendar size={15} /> Agenda
        </NavLink>
        <NavLink to="/panel/avisos" style={tabStyle}>
          Avisos{noLeidos > 0 ? ` (${noLeidos})` : ''}
        </NavLink>
        <NavLink to="/panel/solicitudes" style={tabStyle}>
          <ClipboardList size={15} /> Solicitudes
        </NavLink>
        <NavLink to="/panel/inventario" style={tabStyle}>
          <Package size={15} /> Inventario
        </NavLink>
        <NavLink to="/panel/clientes" style={tabStyle}>
          <CreditCard size={15} /> Tratamientos y Pagos
        </NavLink>
        {isAdmin && (
          <>
            <NavLink to="/panel/catalogo" style={tabStyle}>
              <BookOpen size={15} /> Catálogo
            </NavLink>
            <NavLink to="/panel/usuarios" style={tabStyle}>
              <Users size={15} /> Usuarios
            </NavLink>
            <NavLink to="/panel/auditoria" style={tabStyle}>
              <ShieldCheck size={15} /> Auditoría
            </NavLink>
          </>
        )}
        <NavLink to="/panel/configuracion" style={tabStyle}>
          Configuración
        </NavLink>
      </nav>

      <Outlet context={{ avisos, noLeidos, avisosError, alertaSonora, audioBloqueado, setAudioBloqueado }} />
    </div>
  );
}
