import React, { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { callFn } from '../../firebase';
import { extraerMensajeError, formatFechaHora } from '../../utils/format';

/**
 * Sección textual «Avisos» dentro del panel (SIN íconos de campana, parlante ni notificaciones).
 */
export default function NoticesPage() {
  const { avisos = [], noLeidos = 0, avisosError = '' } = useOutletContext() || {};
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState('');

  async function marcarUno(avisoId) {
    setError('');
    try {
      await callFn('marcarAvisoLeido', { avisoId });
    } catch (err) {
      setError(extraerMensajeError(err));
    }
  }

  async function marcarTodos() {
    setProcesando(true);
    setError('');
    try {
      await callFn('marcarTodosAvisosLeidos');
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setProcesando(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
      <div
        className="card-elegant"
        style={{ padding: '1.25rem 1.4rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}
      >
        <div>
          <h2 style={{ fontSize: '1.35rem', color: '#C46A86' }}>Avisos internos</h2>
          <p style={{ fontSize: '0.88rem', color: '#6C525F' }}>
            {noLeidos > 0
              ? `Tienes ${noLeidos} aviso(s) nuevo(s) de reservas pendientes o confirmadas.`
              : 'Todos tus avisos de reservas están al día.'}
          </p>
        </div>

        {noLeidos > 0 && (
          <button
            type="button"
            disabled={procesando}
            onClick={marcarTodos}
            className="btn-secondary"
            style={{ padding: '0.5rem 1rem', fontSize: '0.84rem' }}
          >
            {procesando ? 'Actualizando...' : 'Marcar todos como leídos'}
          </button>
        )}
      </div>

      {(error || avisosError) && (
        <div className="badge badge-danger" style={{ display: 'block', padding: '0.8rem 1rem', borderRadius: '12px' }}>
          {error || avisosError}
        </div>
      )}

      {avisos.length === 0 ? (
        <div className="card-elegant" style={{ padding: '2.5rem', textAlign: 'center', color: '#6C525F' }}>
          No hay avisos registrados todavía. Cuando se guarde una nueva reserva en tu sucursal aparecerá aquí.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {avisos.map((a) => (
            <div
              key={a.id}
              className="card-elegant"
              style={{
                padding: '1.1rem 1.35rem',
                borderLeft: a.leido ? '4px solid #E5B9C7' : '4px solid #B8860B',
                backgroundColor: a.leido ? '#FFFFFF' : '#FFFDF6',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '1rem',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.3rem', flexWrap: 'wrap' }}>
                  <span className={a.leido ? 'badge' : 'badge badge-gold'} style={{ fontSize: '0.74rem' }}>
                    {a.leido ? 'Leído' : 'Nuevo'}
                  </span>
                  <span style={{ fontSize: '0.78rem', color: '#6C525F' }}>{a.sucursalNombre}</span>
                  <span style={{ fontSize: '0.78rem', color: '#8A6F7D' }}>{formatFechaHora(a.creadoEn)}</span>
                </div>
                <div style={{ fontSize: '0.93rem', color: '#2C1622', fontWeight: a.leido ? 500 : 700 }}>
                  {a.mensaje}
                </div>
              </div>

              {!a.leido && (
                <button
                  type="button"
                  onClick={() => marcarUno(a.id)}
                  className="btn-secondary"
                  style={{ padding: '0.42rem 0.9rem', fontSize: '0.82rem' }}
                >
                  Marcar como leído
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
