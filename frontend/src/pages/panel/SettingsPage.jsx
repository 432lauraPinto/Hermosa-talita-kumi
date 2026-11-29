import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { extraerMensajeError } from '../../utils/format';
import { prepararAudioEnInteraccion, reproducirAvisoSonoro } from '../../utils/soundAlert';

/**
 * Panel de Configuración:
 * - Interruptor textual «Alerta sonora de nuevas reservas» guardado en `preferencias_usuario/{uid}`
 * - SIN íconos de campana, parlante ni sonido
 * - Explicación textual si el navegador bloqueó la reproducción automática
 * - (Solo admin) interruptor global de paquetes de sesiones (`configuracion/general.paquetesHabilitados`)
 */
export default function SettingsPage() {
  const { user, isAdmin } = useAuth();
  const { alertaSonora = true, audioBloqueado = false, setAudioBloqueado } = useOutletContext() || {};
  const [paquetesHabilitados, setPaquetesHabilitados] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'configuracion', 'general'),
      (snap) => {
        if (snap.exists()) setPaquetesHabilitados(snap.data().paquetesHabilitados !== false);
      },
      (err) => {
        console.warn('[SettingsPage] Error leyendo configuración:', err.message);
      }
    );
    return () => unsub();
  }, []);

  async function cambiarSonido(activado) {
    if (!user?.uid) return;
    setGuardando(true);
    setError('');
    setMsg('');
    try {
      await prepararAudioEnInteraccion();
      await setDoc(
        doc(db, 'preferencias_usuario', user.uid),
        { alertaSonoraReservas: Boolean(activado), actualizadoEn: serverTimestamp() },
        { merge: true }
      );
      setMsg(
        activado
          ? 'Alerta sonora de nuevas reservas activada.'
          : 'Alerta sonora desactivada. Los avisos visuales seguirán apareciendo en la sección Avisos.'
      );
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setGuardando(false);
    }
  }

  async function probarSonido() {
    setMsg('');
    await prepararAudioEnInteraccion();
    const res = await reproducirAvisoSonoro();
    if (res.reproducido) {
      setAudioBloqueado?.(false);
      setMsg('Sonido de prueba reproducido correctamente.');
    } else {
      setAudioBloqueado?.(true);
      setMsg('El navegador bloqueó el audio. Revisa los permisos de sonido del sitio en la barra de direcciones.');
    }
  }

  async function togglePaquetes(valor) {
    setGuardando(true);
    setError('');
    setMsg('');
    try {
      await setDoc(
        doc(db, 'configuracion', 'general'),
        { paquetesHabilitados: Boolean(valor), actualizadoEn: serverTimestamp() },
        { merge: true }
      );
      setMsg(valor ? 'Paquetes de sesiones habilitados.' : 'Paquetes de sesiones desactivados.');
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', maxWidth: '720px' }}>
      {error && <div className="badge badge-danger" style={{ display: 'block', padding: '0.8rem 1rem', borderRadius: '12px' }}>{error}</div>}
      {msg && <div className="badge badge-success" style={{ display: 'block', padding: '0.8rem 1rem', borderRadius: '12px' }}>{msg}</div>}

      <div className="card-elegant" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <h2 style={{ fontSize: '1.35rem', color: '#C46A86' }}>Preferencias de avisos</h2>

        <label
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
            padding: '1rem',
            borderRadius: '14px',
            backgroundColor: '#FFF9F6',
            border: '1px solid #F6C6D3',
            cursor: 'pointer',
          }}
        >
          <div>
            <div style={{ fontWeight: 800, color: '#2C1622', fontSize: '0.96rem' }}>
              Alerta sonora de nuevas reservas
            </div>
            <div style={{ fontSize: '0.84rem', color: '#6C525F', marginTop: '0.2rem' }}>
              Emite un sonido breve una sola vez cuando entra una nueva reserva en tu sucursal. Los avisos visuales
              continúan activos incluso si apagas el sonido.
            </div>
          </div>
          <input
            type="checkbox"
            disabled={guardando}
            checked={alertaSonora}
            onChange={(e) => cambiarSonido(e.target.checked)}
            style={{ width: '20px', height: '20px', accentColor: '#C46A86', flexShrink: 0 }}
          />
        </label>

        {audioBloqueado && (
          <div className="badge badge-warning" style={{ display: 'block', padding: '0.9rem 1rem', borderRadius: '12px', lineHeight: 1.5 }}>
            <strong>Tu navegador restringió la reproducción automática de audio.</strong> Los avisos visuales siguen
            llegando con normalidad. Para habilitar el sonido, haz clic en «Probar alerta sonora» o autoriza el permiso
            de «Sonido» en el candado de la barra de direcciones de tu navegador.
          </div>
        )}

        <div>
          <button type="button" onClick={probarSonido} className="btn-secondary" style={{ padding: '0.5rem 1.1rem', fontSize: '0.86rem' }}>
            Probar alerta sonora
          </button>
        </div>
      </div>

      {isAdmin && (
        <div className="card-elegant" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <h2 style={{ fontSize: '1.3rem', color: '#C46A86' }}>Configuración general del centro</h2>
          <label
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '1rem',
              padding: '1rem',
              borderRadius: '14px',
              backgroundColor: '#FFF9F6',
              border: '1px solid #F6C6D3',
              cursor: 'pointer',
            }}
          >
            <div>
              <div style={{ fontWeight: 800, color: '#2C1622', fontSize: '0.95rem' }}>
                Habilitar paquetes de sesiones
              </div>
              <div style={{ fontSize: '0.84rem', color: '#6C525F', marginTop: '0.2rem' }}>
                Permite ofrecer y gestionar paquetes de N sesiones con control de sesiones consumidas y restantes.
              </div>
            </div>
            <input
              type="checkbox"
              disabled={guardando}
              checked={paquetesHabilitados}
              onChange={(e) => togglePaquetes(e.target.checked)}
              style={{ width: '20px', height: '20px', accentColor: '#C46A86', flexShrink: 0 }}
            />
          </label>
        </div>
      )}
    </div>
  );
}
