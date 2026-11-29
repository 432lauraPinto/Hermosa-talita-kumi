import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import { useAuth } from '../context/AuthContext';
import {
  confirmarActivacionMfa,
  desactivarMfa,
  iniciarConfiguracionMfa,
  MFA_MODE,
  regenerarCodigosRecuperacion,
} from '../services/mfaAdapter';
import { segundosRestantesPaso } from '../utils/totpClient';
import { extraerMensajeError } from '../utils/format';
import { ShieldCheck, KeyRound, Copy, Download, RefreshCw, ShieldOff, CheckCircle2, Clock } from 'lucide-react';

export default function SecuritySettingsPage() {
  const { firebaseUser, user, isStaff, mfaEnabled, mfaBackupRemaining } = useAuth();

  // Estado del asistente de activación
  const [setupData, setSetupData] = useState(null); // { secretB32, secretManual, otpauthUrl, qrDataUrl }
  const [codigoActivacion, setCodigoActivacion] = useState('');
  const [backupCodesOnce, setBackupCodesOnce] = useState([]);

  // Estado para desactivar / regenerar códigos
  const [codigoGestion, setCodigoGestion] = useState('');
  const [usarBackupDesactivar, setUsarBackupDesactivar] = useState(false);

  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [copiado, setCopiado] = useState('');
  const [segundos, setSegundos] = useState(() => segundosRestantesPaso());

  useEffect(() => {
    const id = window.setInterval(() => setSegundos(segundosRestantesPaso()), 1000);
    return () => window.clearInterval(id);
  }, []);

  async function comenzarActivacion() {
    setError('');
    setMsg('');
    setBackupCodesOnce([]);
    setCodigoActivacion('');
    try {
      const init = iniciarConfiguracionMfa({ email: user?.email });
      const qrDataUrl = await QRCode.toDataURL(init.otpauthUrl, {
        width: 220,
        margin: 2,
        color: { dark: '#2C1622', light: '#FFFFFF' },
      });
      setSetupData({ ...init, qrDataUrl });
    } catch (err) {
      setError(extraerMensajeError(err));
    }
  }

  async function handleConfirmarActivacion(e) {
    e.preventDefault();
    if (!setupData) return;
    setProcesando(true);
    setError('');
    setMsg('');
    try {
      const res = await confirmarActivacionMfa({
        firebaseUser,
        secretB32: setupData.secretB32,
        codigo: codigoActivacion,
      });
      setSetupData(null);
      setCodigoActivacion('');
      setBackupCodesOnce(res.backupCodes || []);
      setMsg('¡2FA activado correctamente con Google Authenticator! Guarda ahora tus 8 códigos de recuperación.');
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setProcesando(false);
    }
  }

  async function handleDesactivar(e) {
    e.preventDefault();
    setProcesando(true);
    setError('');
    setMsg('');
    try {
      await desactivarMfa({
        firebaseUser,
        codigo: codigoGestion,
        esCodigoRecuperacion: usarBackupDesactivar,
      });
      setCodigoGestion('');
      setBackupCodesOnce([]);
      setMsg('La verificación en dos pasos (2FA) fue desactivada para tu cuenta.');
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setProcesando(false);
    }
  }

  async function handleRegenerarCodigos() {
    if (!codigoGestion || codigoGestion.length !== 6) {
      setError('Ingresa primero el código actual de 6 dígitos de Google Authenticator para regenerar los códigos.');
      return;
    }
    setProcesando(true);
    setError('');
    setMsg('');
    try {
      const res = await regenerarCodigosRecuperacion({ firebaseUser, codigo: codigoGestion });
      setCodigoGestion('');
      setBackupCodesOnce(res.backupCodes || []);
      setMsg('Se generaron 8 nuevos códigos de recuperación. Los códigos anteriores quedaron anulados.');
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setProcesando(false);
    }
  }

  async function copiarTexto(texto, etiqueta) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(etiqueta);
      window.setTimeout(() => setCopiado(''), 2500);
    } catch {
      setError('No se pudo copiar automáticamente; selecciona y copia el texto manualmente.');
    }
  }

  function descargarCodigosTxt() {
    if (backupCodesOnce.length === 0) return;
    const contenido = [
      'HERMOSA TALITA KUMI — Códigos de recuperación 2FA (Google Authenticator)',
      `Cuenta: ${user?.email || ''}`,
      'Cada código es de un solo uso. Guárdalos en un lugar seguro.',
      '',
      ...backupCodesOnce,
      '',
    ].join('\n');
    const blob = new Blob([contenido], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'codigos-recuperacion-2fa-htk.txt';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="container" style={{ padding: '2.5rem 1.5rem', maxWidth: '820px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
        <div>
          <span className="badge badge-gold">Seguridad de la cuenta • Estándar TOTP RFC 6238</span>
          <h1 style={{ fontSize: '2rem', color: '#C46A86', marginTop: '0.35rem' }}>
            Verificación en dos pasos (2FA)
          </h1>
          <p style={{ color: '#6C525F', fontSize: '0.92rem' }}>
            Protege tu cuenta con códigos temporales de 6 dígitos usando <strong>Google Authenticator</strong> (compatible
            con el emulador local y el Plan Gratuito de Firebase, modo <code>{MFA_MODE}</code>).
          </p>
        </div>
        <Link to={isStaff ? '/panel' : '/mis-citas'} className="btn-secondary" style={{ padding: '0.5rem 1rem', fontSize: '0.86rem' }}>
          Volver a mi cuenta
        </Link>
      </div>

      {error && (
        <div className="badge badge-danger" style={{ display: 'block', padding: '0.85rem 1rem', borderRadius: '12px', marginBottom: '1rem' }}>
          {error}
        </div>
      )}
      {msg && (
        <div className="badge badge-success" style={{ display: 'block', padding: '0.85rem 1rem', borderRadius: '12px', marginBottom: '1rem' }}>
          {msg}
        </div>
      )}

      {/* Tarjeta de estado actual */}
      <div className="card-elegant" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '14px',
                backgroundColor: mfaEnabled ? '#E8F8F0' : '#FDF1F4',
                border: `1.5px solid ${mfaEnabled ? '#A3E3C1' : '#F6C6D3'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: mfaEnabled ? '#156E42' : '#C46A86',
              }}
            >
              <ShieldCheck size={24} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '1.08rem' }}>Google Authenticator</strong>
                <span className={mfaEnabled ? 'badge badge-success' : 'badge badge-warning'}>
                  {mfaEnabled ? 'Activo' : 'Inactivo'}
                </span>
              </div>
              <div style={{ fontSize: '0.85rem', color: '#6C525F', marginTop: '0.2rem' }}>
                {mfaEnabled
                  ? `Cada vez que inicies sesión se solicitará el código de 6 dígitos. Códigos de recuperación disponibles: ${mfaBackupRemaining} de 8.`
                  : isStaff
                    ? 'Recomendado para cuentas de Administrador y Encargado que gestionan reservas, pagos e inventario.'
                    : 'Actívalo para añadir una capa adicional de seguridad al acceder a tus citas e historial.'}
              </div>
            </div>
          </div>

          {!mfaEnabled && !setupData && (
            <button type="button" onClick={comenzarActivacion} className="btn-primary">
              <ShieldCheck size={17} /> Activar 2FA
            </button>
          )}
        </div>
      </div>

      {/* Códigos de recuperación mostrados una única vez tras activar o regenerar */}
      {backupCodesOnce.length > 0 && (
        <div
          className="card-elegant card-gold-border"
          style={{ padding: '1.6rem', marginBottom: '1.5rem', backgroundColor: '#FFFDF7' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#926A08', fontWeight: 800, fontSize: '1.05rem', marginBottom: '0.45rem' }}>
            <KeyRound size={19} /> Guarda tus 8 códigos de recuperación (se muestran solo esta vez)
          </div>
          <p style={{ fontSize: '0.86rem', color: '#5A4550', marginBottom: '1rem' }}>
            Si alguna vez pierdes acceso a tu celular, cualquiera de estos códigos te permitirá iniciar sesión una sola
            vez. Se almacenan únicamente como hashes criptográficos SHA-256.
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(165px, 1fr))',
              gap: '0.6rem',
              marginBottom: '1.1rem',
            }}
          >
            {backupCodesOnce.map((c) => (
              <div
                key={c}
                style={{
                  padding: '0.6rem 0.8rem',
                  borderRadius: '10px',
                  backgroundColor: '#FFFFFF',
                  border: '1.5px solid #E5C37A',
                  fontFamily: 'monospace',
                  fontWeight: 800,
                  fontSize: '0.95rem',
                  textAlign: 'center',
                  color: '#2C1622',
                }}
              >
                {c}
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => copiarTexto(backupCodesOnce.join('\n'), 'backup')}
              className="btn-secondary"
              style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}
            >
              <Copy size={15} /> {copiado === 'backup' ? '¡Copiados!' : 'Copiar todos'}
            </button>
            <button
              type="button"
              onClick={descargarCodigosTxt}
              className="btn-gold"
              style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}
            >
              <Download size={15} /> Descargar .txt
            </button>
          </div>
        </div>
      )}

      {/* Asistente en pasos para activar 2FA */}
      {!mfaEnabled && setupData && (
        <div className="card-elegant" style={{ padding: '1.8rem', display: 'grid', gap: '1.5rem' }}>
          <div>
            <h2 style={{ fontSize: '1.3rem', color: '#C46A86', marginBottom: '0.4rem' }}>
              Paso 1: Escanea el código QR con Google Authenticator
            </h2>
            <p style={{ fontSize: '0.88rem', color: '#6C525F' }}>
              Abre <strong>Google Authenticator</strong> (o Microsoft Authenticator / Authy) en tu teléfono, pulsa{' '}
              <strong>«+» → «Escanear código QR»</strong>. El código QR se generó localmente en tu navegador.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.5rem', alignItems: 'center' }}>
            <div style={{ textAlign: 'center' }}>
              <img
                src={setupData.qrDataUrl}
                alt="Código QR para Google Authenticator"
                style={{
                  width: '220px',
                  height: '220px',
                  borderRadius: '16px',
                  border: '2px solid #F6C6D3',
                  backgroundColor: '#FFFFFF',
                  margin: '0 auto',
                  display: 'block',
                }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#4A3B43' }}>
                ¿No puedes escanear? Ingresa esta clave manual (Base32):
              </div>
              <div
                style={{
                  padding: '0.8rem 1rem',
                  borderRadius: '12px',
                  backgroundColor: '#FFF9F6',
                  border: '1.5px dashed #E5B9C7',
                  fontFamily: 'monospace',
                  fontWeight: 800,
                  fontSize: '0.95rem',
                  color: '#9F3E5E',
                  wordBreak: 'break-all',
                }}
              >
                {setupData.secretManual}
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => copiarTexto(setupData.secretB32, 'secret')}
                  className="btn-secondary"
                  style={{ padding: '0.45rem 0.9rem', fontSize: '0.82rem' }}
                >
                  <Copy size={14} /> {copiado === 'secret' ? '¡Clave copiada!' : 'Copiar clave manual'}
                </button>
              </div>
              <div style={{ fontSize: '0.78rem', color: '#6C525F' }}>
                Cuenta: <strong>{user?.email}</strong> • Tipo: <strong>Basado en el tiempo (30 s, 6 dígitos)</strong>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleConfirmarActivacion}
            style={{
              paddingTop: '1.25rem',
              borderTop: '1px solid #F6C6D3',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.9rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h2 style={{ fontSize: '1.25rem', color: '#C46A86' }}>
                Paso 2: Confirma con el código de 6 dígitos
              </h2>
              <span style={{ fontSize: '0.8rem', color: '#926A08', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Clock size={14} /> Renueva en {segundos}s
              </span>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                maxLength={6}
                className="form-control"
                value={codigoActivacion}
                onChange={(e) => setCodigoActivacion(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                style={{
                  maxWidth: '220px',
                  textAlign: 'center',
                  fontSize: '1.35rem',
                  letterSpacing: '0.35rem',
                  fontWeight: 800,
                }}
              />
              <button type="submit" disabled={procesando || codigoActivacion.length !== 6} className="btn-primary">
                <CheckCircle2 size={17} /> {procesando ? 'Activando...' : 'Confirmar y activar 2FA'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSetupData(null);
                  setCodigoActivacion('');
                  setError('');
                }}
                className="btn-secondary"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Gestión cuando 2FA ya está activo */}
      {mfaEnabled && (
        <div className="card-elegant" style={{ padding: '1.6rem', display: 'grid', gap: '1.1rem' }}>
          <h2 style={{ fontSize: '1.25rem', color: '#C46A86' }}>Administrar tu 2FA activo</h2>
          <p style={{ fontSize: '0.88rem', color: '#6C525F' }}>
            Para regenerar tus 8 códigos de recuperación o desactivar la verificación en dos pasos, confirma tu
            identidad ingresando un código vigente de Google Authenticator.
          </p>

          <form onSubmit={handleDesactivar} style={{ display: 'grid', gap: '0.9rem' }}>
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="text"
                inputMode={usarBackupDesactivar ? 'text' : 'numeric'}
                required
                maxLength={usarBackupDesactivar ? 20 : 6}
                className="form-control"
                value={codigoGestion}
                onChange={(e) =>
                  setCodigoGestion(
                    usarBackupDesactivar
                      ? e.target.value.toUpperCase()
                      : e.target.value.replace(/\D/g, '').slice(0, 6)
                  )
                }
                placeholder={usarBackupDesactivar ? 'HTK-XXXX-XXXX' : 'Código de 6 dígitos'}
                style={{ maxWidth: '240px', fontWeight: 700, textAlign: 'center', letterSpacing: '0.15rem' }}
              />

              {!usarBackupDesactivar && (
                <button
                  type="button"
                  disabled={procesando || codigoGestion.length !== 6}
                  onClick={handleRegenerarCodigos}
                  className="btn-secondary"
                  style={{ padding: '0.6rem 1rem', fontSize: '0.85rem' }}
                >
                  <RefreshCw size={15} /> Regenerar códigos de recuperación
                </button>
              )}

              <button
                type="submit"
                disabled={procesando || (!usarBackupDesactivar && codigoGestion.length !== 6)}
                style={{
                  padding: '0.6rem 1.05rem',
                  borderRadius: '999px',
                  backgroundColor: '#FEECEB',
                  color: '#B52825',
                  border: '1.5px solid #FCA8A6',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                }}
              >
                <ShieldOff size={15} /> {procesando ? 'Procesando...' : 'Desactivar 2FA'}
              </button>
            </div>

            <div>
              <button
                type="button"
                onClick={() => {
                  setUsarBackupDesactivar((v) => !v);
                  setCodigoGestion('');
                  setError('');
                }}
                style={{ fontSize: '0.82rem', color: '#9F3E5E', fontWeight: 700, textDecoration: 'underline' }}
              >
                {usarBackupDesactivar
                  ? 'Usar código de 6 dígitos de Google Authenticator'
                  : 'Desactivar usando un código de recuperación'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
