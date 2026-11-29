import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { formatBs } from '../utils/format';
import FreeImage from './FreeImage';
import { ArrowRight, X } from 'lucide-react';

/**
 * Presentación pública de promociones globales (Módulo 12):
 * - Encabezado único: «Promociones vigentes para todos nuestros clientes»
 * - CERO menciones a sucursales, cero filtros de sede y cero listas de sedes
 * - Fotografías libres sin marco, borde ni sombra
 * - 1 promoción principal grande + composición complementaria para las demás
 * - Porcentaje de descuento calculado exclusivamente por el servidor
 */
export default function PromotionsShowcase({ heading = 'Promociones especiales para ti', isDedicatedPage = false }) {
  const [promociones, setPromociones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detalle, setDetalle] = useState(null);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'promociones'), (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) => p.activa !== false)
        .sort((a, b) => Number(Boolean(b.destacada)) - Number(Boolean(a.destacada)));
      setPromociones(items);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const principal = promociones[0] || null;
  const secundarias = promociones.slice(1);

  return (
    <section className="bg-combined-promos" style={{ padding: isDedicatedPage ? '3rem 1.5rem 4rem' : '3.8rem 1.5rem' }}>
      <div className="container">
        <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
          <div style={{ color: '#926A08', fontWeight: 800, fontSize: '0.84rem', textTransform: 'uppercase', letterSpacing: '1px' }}>
            Promociones vigentes para todos nuestros clientes
          </div>
          {isDedicatedPage ? (
            <h1 style={{ fontSize: 'clamp(2rem, 4vw, 2.7rem)', color: '#C46A86', marginTop: '0.35rem' }}>
              {heading}
            </h1>
          ) : (
            <h2 style={{ fontSize: 'clamp(1.8rem, 3.5vw, 2.3rem)', color: '#C46A86', marginTop: '0.35rem' }}>
              {heading}
            </h2>
          )}
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '2rem', color: '#6C525F' }}>Cargando promociones...</div>
        ) : promociones.length === 0 ? (
          <div
            style={{
              maxWidth: '640px',
              margin: '0 auto',
              textAlign: 'center',
              padding: '2.5rem 1.75rem',
              backgroundColor: 'rgba(255, 255, 255, 0.82)',
              borderRadius: '22px',
            }}
          >
            <h3 style={{ color: '#C46A86', fontSize: '1.4rem', marginBottom: '0.6rem' }}>
              Nuevas promociones muy pronto
            </h3>
            <p style={{ color: '#6C525F', marginBottom: '1.25rem' }}>
              En este momento estamos preparando nuevas propuestas especiales para tu cuidado. Mientras tanto, explora
              nuestro catálogo de servicios y agenda cuando desees.
            </p>
            <Link to="/servicios" className="btn-primary">
              Ver servicios <ArrowRight size={16} />
            </Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
            {/* Promoción principal protagonista */}
            {principal && (
              <article
                className="promo-campaign-item animate-fade-in-up"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                  gap: '2.5rem',
                  alignItems: 'center',
                  padding: '2rem',
                  borderRadius: '26px',
                  background: 'linear-gradient(135deg, rgba(255,255,255,0.88) 0%, rgba(255,248,240,0.92) 100%)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                  <FreeImage
                    src={principal.imagen || '/promo_bano_luna_facial.png'}
                    webpSrc={principal.imagenWebp || '/promo_bano_luna_facial.webp'}
                    alt={principal.titulo}
                    className="promo-free-image"
                    style={{ maxHeight: '360px', width: 'auto', margin: '0 auto' }}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                    <span className="badge badge-gold">{principal.etiqueta || 'Promoción vigente'}</span>
                    <span className="badge badge-mauve">-{principal.porcentajeDescuento}%</span>
                  </div>

                  <h3 style={{ fontSize: 'clamp(1.6rem, 3vw, 2.1rem)', color: '#2C1622', lineHeight: 1.2 }}>
                    {principal.titulo}
                  </h3>

                  <p style={{ fontSize: '1rem', color: '#4A3B43', lineHeight: 1.6 }}>{principal.descripcion}</p>

                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '1rem', marginTop: '0.25rem' }}>
                    <span style={{ fontSize: 'clamp(1.8rem, 3vw, 2.3rem)', fontWeight: 800, color: '#C46A86' }}>
                      {formatBs(principal.precioPromocional)}
                    </span>
                    <span style={{ fontSize: '1.1rem', color: '#8A6F7D', textDecoration: 'line-through' }}>
                      {formatBs(principal.precioHabitual)}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.86rem', color: '#926A08', fontWeight: 700 }}>{principal.vigencia}</div>
                  {principal.condiciones && (
                    <div style={{ fontSize: '0.84rem', color: '#6C525F' }}>{principal.condiciones}</div>
                  )}

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.5rem' }}>
                    <Link
                      to={`/reservar${principal.servicioId ? `?servicioId=${principal.servicioId}&promoId=${principal.id}` : `?promoId=${principal.id}`}`}
                      className="btn-primary"
                    >
                      Reservar ahora <ArrowRight size={16} />
                    </Link>
                    <button type="button" onClick={() => setDetalle(principal)} className="btn-secondary">
                      Ver promoción
                    </button>
                  </div>
                </div>
              </article>
            )}

            {/* Promociones complementarias */}
            {secundarias.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '2rem' }}>
                {secundarias.map((p) => (
                  <article
                    key={p.id}
                    className="promo-campaign-item"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '1rem',
                      padding: '1.75rem',
                      borderRadius: '22px',
                      backgroundColor: 'rgba(255, 255, 255, 0.8)',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.25rem' }}>
                        <FreeImage
                          src={p.imagen || '/promo_masaje_piedras.png'}
                          webpSrc={p.imagenWebp || '/promo_masaje_piedras.webp'}
                          alt={p.titulo}
                          className="promo-free-image"
                          style={{ maxHeight: '220px', width: 'auto', margin: '0 auto' }}
                        />
                      </div>

                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.6rem' }}>
                        <span className="badge badge-gold">{p.etiqueta || 'Oferta especial'}</span>
                        <span className="badge badge-mauve">-{p.porcentajeDescuento}%</span>
                      </div>

                      <h3 style={{ fontSize: '1.35rem', marginBottom: '0.45rem' }}>{p.titulo}</h3>
                      <p style={{ fontSize: '0.92rem', color: '#5A4550', lineHeight: 1.55, marginBottom: '0.75rem' }}>
                        {p.descripcion}
                      </p>
                      <div style={{ fontSize: '0.82rem', color: '#926A08', fontWeight: 700 }}>{p.vigencia}</div>
                    </div>

                    <div>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem', marginBottom: '1rem' }}>
                        <span style={{ fontSize: '1.6rem', fontWeight: 800, color: '#C46A86' }}>
                          {formatBs(p.precioPromocional)}
                        </span>
                        <span style={{ fontSize: '0.98rem', color: '#8A6F7D', textDecoration: 'line-through' }}>
                          {formatBs(p.precioHabitual)}
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                        <Link
                          to={`/reservar${p.servicioId ? `?servicioId=${p.servicioId}&promoId=${p.id}` : `?promoId=${p.id}`}`}
                          className="btn-primary"
                          style={{ padding: '0.6rem 1.2rem', fontSize: '0.88rem' }}
                        >
                          Reservar ahora
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDetalle(p)}
                          className="btn-secondary"
                          style={{ padding: '0.58rem 1.1rem', fontSize: '0.86rem' }}
                        >
                          Ver promoción
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Ver promoción */}
      {detalle && (
        <div className="modal-backdrop" onClick={() => setDetalle(null)}>
          <div className="modal-content" style={{ padding: '1.9rem' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
              <div>
                <span className="badge badge-gold">{detalle.etiqueta || 'Promoción vigente'}</span>{' '}
                <span className="badge badge-mauve">-{detalle.porcentajeDescuento}%</span>
                <h2 style={{ color: '#C46A86', fontSize: '1.5rem', marginTop: '0.45rem' }}>{detalle.titulo}</h2>
              </div>
              <button type="button" onClick={() => setDetalle(null)} aria-label="Cerrar">
                <X size={20} color="#6C525F" />
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.2rem' }}>
              <FreeImage
                src={detalle.imagen}
                webpSrc={detalle.imagenWebp}
                alt={detalle.titulo}
                style={{ maxHeight: '220px', width: 'auto' }}
              />
            </div>

            <p style={{ color: '#4A3B43', marginBottom: '0.85rem' }}>{detalle.descripcion}</p>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.8rem', marginBottom: '0.75rem' }}>
              <span style={{ fontSize: '1.65rem', fontWeight: 800, color: '#C46A86' }}>
                {formatBs(detalle.precioPromocional)}
              </span>
              <span style={{ textDecoration: 'line-through', color: '#8A6F7D' }}>
                {formatBs(detalle.precioHabitual)}
              </span>
            </div>
            <div style={{ fontSize: '0.88rem', marginBottom: '0.45rem' }}>
              <strong>Vigencia:</strong> {detalle.vigencia}
            </div>
            <div style={{ fontSize: '0.88rem', color: '#6C525F', marginBottom: '1.35rem' }}>
              <strong>Condiciones:</strong> {detalle.condiciones || 'Aplicable con reserva previa durante la vigencia.'}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button type="button" onClick={() => setDetalle(null)} className="btn-secondary">
                Cerrar
              </button>
              <Link
                to={`/reservar${detalle.servicioId ? `?servicioId=${detalle.servicioId}&promoId=${detalle.id}` : `?promoId=${detalle.id}`}`}
                className="btn-primary"
              >
                Reservar ahora
              </Link>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
