import React from 'react';
import { Link } from 'react-router-dom';
import HeroCrossfade from '../components/HeroCrossfade';
import VerseRotator from '../components/VerseRotator';
import FreeImage from '../components/FreeImage';
import PromotionsShowcase from '../components/PromotionsShowcase';
import { Calendar, ArrowRight } from 'lucide-react';

/**
 * Portada principal (Módulo 08):
 * 1. Hero en 2 columnas (texto, versículo y SOLO dos botones: «Agendar cita» y «Ver servicios») + crossfade sin marcos.
 * 2. Sección «La belleza también nace del corazón» con rotación suave de versículos.
 * 3. Sección «¿Por qué elegir Hermosa Talita Kumi?» con foto libre sin marco ni lenguaje médico.
 * 4. Sección «Promociones especiales para ti» (global, sin mencionar sucursales).
 */
export default function HomePage() {
  return (
    <div>
      {/* 1. PORTADA DINÁMICA (TWO-COLUMN HERO) */}
      <section
        className="bg-combined-hero"
        style={{
          padding: 'clamp(2.5rem, 5vw, 4.5rem) 1.5rem',
          borderBottom: '1px solid rgba(229, 185, 199, 0.5)',
        }}
      >
        <div
          className="container"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
            gap: 'clamp(2rem, 4vw, 3.5rem)',
            alignItems: 'center',
          }}
        >
          {/* Columna Izquierda: bienvenida, frase secundaria, versículo y SOLO 2 botones */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            <h1
              style={{
                fontSize: 'clamp(2.2rem, 4.4vw, 3.5rem)',
                lineHeight: 1.15,
                color: '#2C1622',
              }}
            >
              Bienvenida a <br />
              <span style={{ color: '#C46A86' }}>HERMOSA </span>
              <span style={{ color: '#B8860B' }}>TALITA KUMI</span>
            </h1>

            <p style={{ fontSize: '1.18rem', color: '#3E2A34', fontWeight: 600, lineHeight: 1.55 }}>
              Un espacio para dedicarte tiempo, cuidar tu belleza y disfrutar de un momento para ti.
            </p>

            <p style={{ fontSize: '0.98rem', color: '#6C525F', lineHeight: 1.65 }}>
              Cada momento dedicado a tu cuidado es una oportunidad para sentirte bien, renovar tu confianza y
              disfrutar de ti misma.
            </p>

            <VerseRotator compact />

            {/* Exactamente DOS botones oficiales: Agendar cita y Ver servicios */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginTop: '0.4rem' }}>
              <Link to="/reservar" className="btn-primary">
                <Calendar size={18} /> Agendar cita
              </Link>
              <Link to="/servicios" className="btn-secondary">
                Ver servicios <ArrowRight size={16} />
              </Link>
            </div>
          </div>

          {/* Columna Derecha: fotografías grandes libres con efecto crossfade */}
          <div>
            <HeroCrossfade />
          </div>
        </div>
      </section>

      {/* 2. VERSÍCULOS BÍBLICOS Y FRASES INSPIRADORAS */}
      <section
        className="bg-combined-scripture"
        style={{
          padding: '4rem 1.5rem',
          borderBottom: '1px solid rgba(229, 185, 199, 0.45)',
        }}
      >
        <div className="container">
          <div style={{ textAlign: 'center', maxWidth: '720px', margin: '0 auto 2rem' }}>
            <h2 style={{ fontSize: 'clamp(1.8rem, 3.4vw, 2.3rem)', color: '#C46A86', marginBottom: '0.75rem' }}>
              La belleza también nace del corazón
            </h2>
            <p style={{ fontSize: '1rem', color: '#5A4550', lineHeight: 1.65 }}>
              Creemos que cada persona tiene un valor especial y que cuidar de nosotros mismos también puede ser un
              momento de gratitud, amor y bienestar.
            </p>
          </div>

          <VerseRotator />
        </div>
      </section>

      {/* 3. ¿POR QUÉ ELEGIR HERMOSA TALITA KUMI? (foto libre sin marco ni sombra) */}
      <section
        className="bg-combined-services"
        style={{
          padding: '4rem 1.5rem',
          borderBottom: '1px solid rgba(229, 185, 199, 0.45)',
        }}
      >
        <div
          className="container"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: '2.5rem',
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#926A08', textTransform: 'uppercase', letterSpacing: '1px' }}>
              Cuidado estético con calidez
            </div>
            <h2 style={{ fontSize: 'clamp(1.8rem, 3.4vw, 2.3rem)', color: '#C46A86', lineHeight: 1.2 }}>
              ¿Por qué elegir Hermosa Talita Kumi?
            </h2>
            <p style={{ fontSize: '1.08rem', color: '#3E2A34', lineHeight: 1.7 }}>
              Te ofrecemos atención cercana, un ambiente acogedor y servicios de belleza y cuidado estético realizados
              con dedicación.
            </p>
            <p style={{ fontSize: '0.94rem', color: '#6C525F', lineHeight: 1.65 }}>
              Cada visita está pensada para tu bienestar, atendida por personal del centro estético en un espacio
              sereno y respetuoso.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <FreeImage
              src="/elegirnos_spa_bienestar.png"
              webpSrc="/elegirnos_spa_bienestar.webp"
              alt="Ambiente acogedor de cuidado estético y bienestar en Hermosa Talita Kumi"
              style={{ maxHeight: '380px', width: 'auto', margin: '0 auto' }}
            />
            <span style={{ fontSize: '0.72rem', color: '#8A6F7D', marginTop: '0.4rem' }}>
              Imagen ilustrativa provisional
            </span>
          </div>
        </div>
      </section>

      {/* 4. PROMOCIONES EN EL INICIO (GLOBALES, SIN MENCIONAR SUCURSALES) */}
      <PromotionsShowcase heading="Promociones especiales para ti" />
    </div>
  );
}
