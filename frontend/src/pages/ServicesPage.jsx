import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import VerseRotator from '../components/VerseRotator';
import FreeImage from '../components/FreeImage';
import { ArrowRight } from 'lucide-react';

/**
 * Página «Servicios» (pública, Módulo 09):
 * 1. Bloque inspirador (versículo rotativo + imagen libre sin marco).
 * 2. Título «Conoce nuestros servicios» (sin cantidades fijas).
 * 3. Tarjetas visuales de categoría cargadas dinámicamente desde `categorias_servicios`,
 *    con fotografía libre sin marco y completamente seleccionables por clic o teclado.
 */
export default function ServicesPage() {
  const [categorias, setCategorias] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'categorias_servicios'), (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((c) => c.activa !== false)
        .sort((a, b) => (a.orden || 0) - (b.orden || 0));
      setCategorias(list);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  return (
    <div>
      {/* 1. Bloque inspirador: versículo a un lado e imagen libre al otro */}
      <section className="bg-combined-hero" style={{ padding: '3rem 1.5rem', borderBottom: '1px solid rgba(229, 185, 199, 0.45)' }}>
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
              Cuidado estético integral
            </div>
            <h1 style={{ fontSize: 'clamp(2rem, 4vw, 2.9rem)', color: '#C46A86', lineHeight: 1.18 }}>
              Conoce nuestros servicios
            </h1>
            <p style={{ fontSize: '1rem', color: '#5A4550', lineHeight: 1.6 }}>
              Explora cada categoría para ver los tratamientos disponibles, precios referenciales en Bolivianos (Bs),
              duración estimada y sucursales donde se brinda cada servicio.
            </p>
            <VerseRotator compact />
          </div>

          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <FreeImage
              src="/hero_chica_tratamiento_facial.png"
              alt="Cuidado facial y bienestar en Hermosa Talita Kumi"
              priority
              style={{ maxHeight: '340px', width: 'auto' }}
            />
          </div>
        </div>
      </section>

      {/* 2 & 3. Categorías dinámicas desde Firestore (fotografías libres sin marco) */}
      <section className="container" style={{ padding: '3.5rem 1.5rem' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '2rem', color: '#6C525F' }}>Cargando categorías de servicios...</div>
        ) : categorias.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2rem', color: '#6C525F' }}>
            No hay categorías de servicios activas en este momento.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '2rem' }}>
            {categorias.map((cat) => (
              <Link
                key={cat.id}
                to={`/servicios/${cat.codigo}`}
                className="category-link-card"
                aria-label={`Explorar categoría ${cat.nombre}`}
              >
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '200px', marginBottom: '1rem' }}>
                  <FreeImage
                    src={cat.imagen || '/cat_facial.png'}
                    webpSrc={cat.imagenWebp || null}
                    alt={cat.nombre}
                    style={{ maxHeight: '200px', width: 'auto', margin: '0 auto' }}
                  />
                </div>

                <h2 style={{ fontSize: '1.35rem', color: '#C46A86', marginBottom: '0.45rem' }}>{cat.nombre}</h2>
                <p style={{ fontSize: '0.92rem', color: '#5A4550', lineHeight: 1.55, flex: 1, marginBottom: '1rem' }}>
                  {cat.descripcion}
                </p>

                <span style={{ color: '#926A08', fontWeight: 800, fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  Ver tratamientos <ArrowRight size={16} />
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
