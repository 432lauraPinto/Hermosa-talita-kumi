import React, { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { verificarSegundoFactor } from '../services/mfaAdapter';
import { segundosRestantesPaso } from '../utils/totpClient';
import { extraerMensajeError } from '../utils/format';
import { ShieldCheck, KeyRound, LogOut, Clock } from 'lucide-react';

export default function VerifyMfaPage() {
  const { firebaseUser, user, isStaff, mfaPending, mfaLockedUntil, loading, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [codigo, setCodigo] = useState('');
  const [usarRecuperacion, setUsarRecuperacion] = useState(false);
  const [verificando, setVerificando] = useState(false);
  const [error, setError] = useState('');
  const [segundos, setSegundos] = useState(() => segundosRestantesPaso());

  useEffect(() => {
    const id = window.setInterval(() => {
      setSegundos(segundosRestantesPaso());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  if (loading) {
    return (
      <div style={{ padding: '4rem 1.5rem', textAlign: 'center', color: '#6C525F' }}>
        Verificando sesión...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!mfaPending) {
    const from = location.state?.from;
    const destinoDefault = isStaff ? '/panel' : '/mis-citas';
    const destino = from && from !== '/verificar-2fa' && from !== '/login' ? from : destinoDefault;
    return <Navigate to={destino} replace />;
  }

  const bloqueadoMin =
    mfaLockedUntil && Number(mfaLockedUntil) > Date.now()
      ? Math.max(1, Math.ceil((Number(mfaLockedUntil) - Date.now()) / 60000))
      : 0;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setVerificando(true);
    try {
      await verificarSegundoFactor({
        firebaseUser,
        codigo,
        esCodigoRecuperacion: usarRecuperacion,
      });
      const from = location.state?.from;
      const destinoDefault = isStaff ? '/panel' : '/mis-citas';
      const destino = from && from !== '/verificar-2fa' && from !== '/login' ? from : destinoDefault;
      navigate(destino, { replace: true });
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setVerificando(false);
    }
  }

  async function handleSalir() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="container" style={{ padding: '3rem 1.5rem', maxWidth: '480px' }}>
      <div className="card-elegant" style={{ padding: '2.2rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '18px',
              margin: '0 auto 0.9rem',
              backgroundColor: '#FDF1F4',
              border: '1.5px solid #F6C6D3',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#C46A86',
            }}
          >
            <ShieldCheck size={28} />
          </div>
          <h1 style={{ fontSize: '1.75rem', color: '#C46A86' }}>Verificación en dos pasos</h1>
          <p style={{ color: '#6C525F', fontSize: '0.9rem', marginTop: '0.35rem' }}>
            Sesión iniciada como <strong>{user.email}</strong>.<br />
            {usarRecuperacion
              ? 'Ingresa uno de tus códigos de recuperación de un solo uso.'
              : 'Abre Google Authenticator e ingresa el código de 6 dígitos.'}
          </p>
        </div>

        {bloqueadoMin > 0 && (
          <div
            className="badge badge-warning"
            style={{ display: 'block', padding: '0.85rem 1rem', borderRadius: '12px', marginBottom: '1rem' }}
          >
            Verificación temporalmente bloqueada por demasiados intentos fallidos. Espera aproximadamente{' '}
            <strong>{bloqueadoMin} minuto(s)</strong> o solicita restablecimiento al administrador.
          </div>
        )}

        {error && (
          <div
            className="badge badge-danger"
            style={{ display: 'block', padding: '0.8rem 1rem', borderRadius: '12px', marginBottom: '1rem' }}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {!usarRecuperacion ? (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <label htmlFor="mfa-totp-input" style={{ fontSize: '0.85rem', fontWeight: 700 }}>
                  Código de Google Authenticator (6 dígitos)
                </label>
                <span style={{ fontSize: '0.78rem', color: '#926A08', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Clock size={13} /> {segundos}s
                </span>
              </div>
              <input
                id="mfa-totp-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                required
                maxLength={6}
                className="form-control"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                style={{
                  textAlign: 'center',
                  fontSize: '1.6rem',
                  letterSpacing: '0.45rem',
                  fontWeight: 800,
                }}
              />
              <div
                style={{
                  height: '4px',
                  borderRadius: '999px',
                  backgroundColor: '#F6C6D3',
                  marginTop: '0.5rem',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${(segundos / 30) * 100}%`,
                    backgroundColor: segundos <= 6 ? '#B8860B' : '#C46A86',
                    transition: 'width 0.9s linear',
                  }}
                />
              </div>
            </div>
          ) : (
            <div>
              <label htmlFor="mfa-backup-input" style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                Código de recuperación
              </label>
              <input
                id="mfa-backup-input"
                type="text"
                autoFocus
                required
                className="form-control"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                placeholder="HTK-XXXX-XXXX"
                style={{
                  textAlign: 'center',
                  fontSize: '1.15rem',
                  letterSpacing: '0.12rem',
                  fontWeight: 700,
                }}
              />
            </div>
          )}

          <button
            type="submit"
            disabled={verificando || bloqueadoMin > 0 || (!usarRecuperacion && codigo.length !== 6)}
            className="btn-primary"
            style={{ width: '100%' }}
          >
            <ShieldCheck size={17} /> {verificando ? 'Verificando...' : 'Verificar y continuar'}
          </button>
        </form>

        <div
          style={{
            marginTop: '1.25rem',
            paddingTop: '1rem',
            borderTop: '1px dashed #E5B9C7',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.5rem',
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            onClick={() => {
              setUsarRecuperacion((v) => !v);
              setCodigo('');
              setError('');
            }}
            style={{ fontSize: '0.83rem', color: '#9F3E5E', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          >
            <KeyRound size={14} />
            {usarRecuperacion ? 'Usar código de Google Authenticator' : 'Usar un código de recuperación'}
          </button>

          <button
            type="button"
            onClick={handleSalir}
            style={{ fontSize: '0.83rem', color: '#6C525F', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          >
            <LogOut size={14} /> Cerrar sesión
          </button>
        </div>
      </div>
    </div>
  );
}
