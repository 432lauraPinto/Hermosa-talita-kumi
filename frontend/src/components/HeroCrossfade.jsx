import React, { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import FreeImage from './FreeImage';

const FALLBACK_IMAGES = [
  { id: 'f1', imagenUrl: '/hero_chica_tratamiento_facial.png', imagenWebpUrl: null, alt: 'Mujer disfrutando un tratamiento facial cosmético', orden: 1, activa: true },
  { id: 'f2', imagenUrl: '/hero_chica_producto_serum.png', imagenWebpUrl: null, alt: 'Cuidado facial con sérum hidratante', orden: 2, activa: true },
  { id: 'f3', imagenUrl: '/hero_chica_mascarilla_spa.png', imagenWebpUrl: null, alt: 'Momento de bienestar con mascarilla nutritiva', orden: 3, activa: true },
  { id: 'f4', imagenUrl: '/hero_chica_producto_crema.png', imagenWebpUrl: null, alt: 'Cuidado estético corporal y crema hidratante', orden: 4, activa: true },
];

/**
 * Crossfade real de dos capas superpuestas SIN carrusel, SIN flechas, SIN marco,
 * SIN tarjeta ni panel de texto superpuesto.
 * - Transición: 1.2 s (dentro del rango 1–1.5 s)
 * - Permanencia: 4.5 s (dentro del rango 4–5 s)
 * - Precarga de la siguiente imagen
 * - Pausa automática en pestaña oculta + botón discreto «Pausar» / «Reanudar»
 * - Respeta prefers-reduced-motion mostrando una sola foto fija
 */
export default function HeroCrossfade() {
  const [images, setImages] = useState(FALLBACK_IMAGES);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [nextIdx, setNextIdx] = useState(null);
  const [fading, setFading] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [tabHidden, setTabHidden] = useState(typeof document !== 'undefined' ? document.hidden : false);
  const fadeTimerRef = useRef(null);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'portada_imagenes'), (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((i) => i.activa !== false && i.imagenUrl)
        .sort((a, b) => (a.orden || 0) - (b.orden || 0));
      if (list.length > 0) setImages(list);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onMq = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onMq);

    const onVis = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);

    return () => {
      mq.removeEventListener?.('change', onMq);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Precarga de la siguiente imagen para evitar espacios vacíos
  useEffect(() => {
    if (images.length <= 1) return;
    const upcoming = images[(currentIdx + 1) % images.length];
    if (upcoming?.imagenUrl) {
      const pre = new Image();
      pre.src = upcoming.imagenWebpUrl || upcoming.imagenUrl;
    }
  }, [currentIdx, images]);

  useEffect(() => {
    if (reducedMotion || paused || tabHidden || images.length <= 1) return;

    const stayTimer = setTimeout(() => {
      const target = (currentIdx + 1) % images.length;
      setNextIdx(target);
      requestAnimationFrame(() => {
        setFading(true);
      });

      fadeTimerRef.current = setTimeout(() => {
        setCurrentIdx(target);
        setFading(false);
        setNextIdx(null);
      }, 1250);
    }, 4500);

    return () => {
      clearTimeout(stayTimer);
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
    };
  }, [currentIdx, images.length, paused, reducedMotion, tabHidden]);

  const baseImg = images[currentIdx % images.length] || FALLBACK_IMAGES[0];
  const topImg = nextIdx !== null ? images[nextIdx % images.length] : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
      {/* Contenedor totalmente libre: sin marco, sin borde, sin fondo de caja, sin sombra */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          minHeight: 'clamp(320px, 46vw, 490px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'transparent',
          border: 0,
          boxShadow: 'none',
        }}
      >
        {/* Capa inferior (imagen actual) */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            opacity: fading ? 0 : 1,
            transition: reducedMotion ? 'none' : 'opacity 1.2s ease-in-out',
          }}
        >
          <FreeImage
            src={baseImg.imagenUrl}
            webpSrc={baseImg.imagenWebpUrl}
            alt={baseImg.alt || 'Servicio de belleza en Hermosa Talita Kumi'}
            priority={currentIdx === 0}
            style={{ maxHeight: 'clamp(310px, 45vw, 480px)', width: 'auto', margin: '0 auto' }}
          />
        </div>

        {/* Capa superior (siguiente imagen en crossfade) */}
        {topImg && !reducedMotion && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: fading ? 1 : 0,
              transition: 'opacity 1.2s ease-in-out',
            }}
          >
            <FreeImage
              src={topImg.imagenUrl}
              webpSrc={topImg.imagenWebpUrl}
              alt={topImg.alt || 'Servicio de belleza en Hermosa Talita Kumi'}
              priority={false}
              style={{ maxHeight: 'clamp(310px, 45vw, 480px)', width: 'auto', margin: '0 auto' }}
            />
          </div>
        )}
      </div>

      {/* Control discreto de accesibilidad (solo texto, sin carrusel ni flechas) */}
      {!reducedMotion && images.length > 1 && (
        <div style={{ marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            style={{
              fontSize: '0.8rem',
              color: '#6C525F',
              textDecoration: 'underline',
              padding: '0.25rem 0.5rem',
              fontWeight: 600,
            }}
          >
            {paused ? 'Reanudar' : 'Pausar'}
          </button>
          {baseImg.esProvisional && (
            <span style={{ fontSize: '0.72rem', color: '#8A6F7D' }}>Imagen ilustrativa provisional</span>
          )}
        </div>
      )}
    </div>
  );
}
