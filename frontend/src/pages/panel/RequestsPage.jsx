import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db, callFn } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useBranch } from '../../context/BranchContext';
import { extraerMensajeError, formatFecha } from '../../utils/format';

const SIGUIENTES_ESTADOS = {
  recibida: ['en_revision', 'confirmada', 'cancelada'],
  en_revision: ['confirmada', 'lista_para_recoger', 'cancelada'],
  confirmada: ['lista_para_recoger', 'entregada', 'cancelada'],
  lista_para_recoger: ['entregada', 'cancelada'],
  entregada: [],
  cancelada: [],
};

const LABELS = {
  recibida: 'Recibida',
  en_revision: 'En revisión',
  confirmada: 'Confirmada',
  lista_para_recoger: 'Lista para recoger',
  entregada: 'Entregada',
  cancelada: 'Cancelada',
};

export default function RequestsPage() {
  const { user, isEncargado } = useAuth();
  const { sucursalActivaId, sucursalActiva } = useBranch();
  const [solicitudes, setSolicitudes] = useState([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!sucursalActivaId) return;
    if (isEncargado && !user?.sucursales?.includes(sucursalActivaId)) return;
    const q = query(collection(db, 'solicitudes_producto'), where('sucursalPreferida', '==', sucursalActivaId));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.fechaCreacion?.toMillis?.() || 0) - (a.fechaCreacion?.toMillis?.() || 0));
        setSolicitudes(list);
      },
      (err) => {
        console.warn('[RequestsPage] Error leyendo solicitudes:', err.message);
        setError(extraerMensajeError(err));
      }
    );
    return () => unsub();
  }, [sucursalActivaId, isEncargado, user?.sucursales]);

  async function cambiarEstado(solicitudId, nuevoEstado) {
    setError('');
    setMsg('');
    try {
      await callFn('cambiarEstadoSolicitudProducto', { solicitudId, nuevoEstado });
      setMsg(`Solicitud actualizada a "${LABELS[nuevoEstado]}". Recuerda registrar la venta presencial en Inventario cuando se concrete.`);
    } catch (err) {
      setError(extraerMensajeError(err));
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="card-elegant" style={{ padding: '1.2rem 1.4rem' }}>
        <h2 style={{ fontSize: '1.3rem', color: '#C46A86', marginBottom: '0.35rem' }}>
          Solicitudes de productos — {sucursalActiva?.nombre}
        </h2>
        <p style={{ fontSize: '0.86rem', color: '#6C525F' }}>
          Las solicitudes de clientes <strong>no descuentan ni reservan inventario</strong>. Cuando entregues y cobres
          el producto presencialmente, registra la <strong>venta</strong> en la pestaña Inventario.
        </p>
      </div>

      {error && <div className="badge badge-danger" style={{ display: 'block', padding: '0.8rem 1rem', borderRadius: '12px' }}>{error}</div>}
      {msg && <div className="badge badge-success" style={{ display: 'block', padding: '0.8rem 1rem', borderRadius: '12px' }}>{msg}</div>}

      <div className="card-elegant" style={{ overflowX: 'auto' }}>
        {solicitudes.length === 0 ? (
          <div style={{ padding: '2.5rem', textAlign: 'center', color: '#6C525F' }}>
            No hay solicitudes de productos registradas para {sucursalActiva?.nombre}.
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#FDF1F4', textAlign: 'left' }}>
                <th style={{ padding: '0.75rem' }}>Fecha</th>
                <th style={{ padding: '0.75rem' }}>Cliente</th>
                <th style={{ padding: '0.75rem' }}>Productos</th>
                <th style={{ padding: '0.75rem' }}>Observaciones</th>
                <th style={{ padding: '0.75rem' }}>Estado</th>
                <th style={{ padding: '0.75rem' }}>Cambiar estado</th>
              </tr>
            </thead>
            <tbody>
              {solicitudes.map((s) => (
                <tr key={s.id} style={{ borderTop: '1px solid #F6C6D3' }}>
                  <td style={{ padding: '0.75rem' }}>{formatFecha(s.fechaStr)}</td>
                  <td style={{ padding: '0.75rem' }}>
                    <div style={{ fontWeight: 700 }}>{s.clienteNombre}</div>
                    <div style={{ fontSize: '0.78rem', color: '#6C525F' }}>{s.clienteTelefono}</div>
                  </td>
                  <td style={{ padding: '0.75rem', fontWeight: 600 }}>
                    {(s.items || []).map((i) => `${i.productoNombre} × ${i.cantidad}`).join(', ')}
                  </td>
                  <td style={{ padding: '0.75rem', color: '#6C525F' }}>{s.observaciones || '—'}</td>
                  <td style={{ padding: '0.75rem' }}>
                    <span className="badge badge-mauve">{LABELS[s.estado] || s.estado}</span>
                  </td>
                  <td style={{ padding: '0.75rem' }}>
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      {(SIGUIENTES_ESTADOS[s.estado] || []).map((next) => (
                        <button
                          key={next}
                          type="button"
                          onClick={() => cambiarEstado(s.id, next)}
                          className={next === 'cancelada' ? 'badge badge-danger' : 'badge badge-gold'}
                          style={{ cursor: 'pointer' }}
                        >
                          {LABELS[next]}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
