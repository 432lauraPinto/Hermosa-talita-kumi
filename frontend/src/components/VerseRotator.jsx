import React, { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';

const FALLBACK_VERSES = [
  {
    id: 'v1',
    referencia: 'Salmos 139:14',
    version: 'Reina-Valera 1960 [PROVISIONAL – pendiente de verificación]',
    texto: 'Te alabaré; porque formidables, maravillosas son tus obras; estoy maravillado, y mi alma lo sabe muy bien.',
    reflexion: 'Cada persona es una creación maravillosa y tiene un valor único.',
    orden: 1,
    activo: true,
  },
];

/**
 * Rotación suave por opacidad de versículos bíblicos desde Firestore (`versiculos`).
 * - aria-live="polite"
 * - prefers-reduced-motion (versículo fijo)
 * - pausa automática cuando la pestaña está oculta
 * - botón de texto discreto «Pausar» / «Reanudar»
 */
export default function VerseRotator({ compact = false }) {
  const [verses, setVerses] = useState(FALLBACK_VERSES);
  const [idx, setIdx] = useState(0);
  const [visible, setVisible] = useState(true);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [tabHidden, setTabHidden] = useState(typeof document !== 'undefined' ? document.hidden : false);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'versiculos'), (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((v) => v.activo !== false)
        .sort((a, b) => (a.orden || 0) - (b.orden || 0));
      if (list.length > 0) setVerses(list);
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

  useEffect(() => {
    if (reducedMotion || paused || tabHidden || verses.length <= 1) return;

    const timer = setInterval(() => {
      setVisible(false);
      setTimeout(() => {
        setIdx((prev) => (prev + 1) % verses.length);
        setVisible(true);
      }, 450);
    }, 7500);

    return () => clearInterval(timer);
  }, [paused, reducedMotion, tabHidden, verses.length]);

  const current = verses[idx % verses.length] || FALLBACK_VERSES[0];

  if (compact) {
    return (
      <div
        aria-live="polite"
        style={{
          borderLeft: '3px solid #B8860B',
          padding: '0.75rem 1.1rem',
          backgroundColor: 'rgba(255, 250, 246, 0.82)',
          borderRadius: '0 12px 12px 0',
          opacity: visible ? 1 : 0,
          transition: reducedMotion ? 'none' : 'opacity 0.45s ease',
        }}
      >
        <p className="font-scripture" style={{ fontSize: '1.08rem', color: '#2C1622', lineHeight: 1.55 }}>
          «{current.texto}»
        </p>
        <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#926A08', marginTop: '0.3rem' }}>
          — {current.referencia} · <span style={{ fontWeight: 500, color: '#6C525F' }}>{current.version}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      aria-live="polite"
      style={{
        maxWidth: '820px',
        margin: '0 auto',
        padding: '2.2rem 1.5rem',
        backgroundColor: 'rgba(255, 248, 240, 0.9)',
        borderRadius: '22px',
        border: '1px solid #F1D3DC',
        textAlign: 'center',
      }}
    >
      <div
        style={{
          opacity: visible ? 1 : 0,
          transition: reducedMotion ? 'none' : 'opacity 0.5s ease',
        }}
      >
        <blockquote
          className="font-scripture"
          style={{
            fontSize: 'clamp(1.25rem, 2.4vw, 1.65rem)',
            color: '#2C1622',
            lineHeight: 1.6,
            marginBottom: '0.9rem',
          }}
        >
          «{current.texto}»
        </blockquote>

        <div style={{ fontSize: '0.98rem', fontWeight: 800, color: '#926A08' }}>
          — {current.referencia}
        </div>
        <div style={{ fontSize: '0.78rem', color: '#6C525F', marginTop: '0.2rem' }}>
          {current.version}
        </div>

        {/* Separación clara entre versículo y reflexión */}
        <div
          style={{
            width: '72px',
            height: '2px',
            background: 'linear-gradient(90deg, transparent, #D77FA1, #B8860B, transparent)',
            margin: '1.35rem auto',
          }}
        />

        <p style={{ fontSize: '1rem', color: '#8F3C5A', fontWeight: 600, maxWidth: '600px', margin: '0 auto' }}>
          {current.reflexion}
        </p>
      </div>

      <div
        style={{
          marginTop: '1.5rem',
          paddingTop: '0.9rem',
          borderTop: '1px solid rgba(229, 185, 199, 0.45)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
          fontSize: '0.75rem',
          color: '#7A5E6C',
        }}
      >
        <span>Texto bíblico provisional RVR1960 (Sociedades Bíblicas Unidas) — versión final pendiente de confirmación por la propietaria.</span>
        {!reducedMotion && verses.length > 1 && (
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            style={{
              fontSize: '0.8rem',
              color: '#9F3E5E',
              textDecoration: 'underline',
              fontWeight: 700,
              padding: '0.2rem 0.4rem',
            }}
          >
            {paused ? 'Reanudar' : 'Pausar'}
          </button>
        )}
      </div>
    </div>
  );
}
