import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useBranch } from '../context/BranchContext';
import { formatBs } from '../utils/format';
import FreeImage from '../components/FreeImage';
import { ArrowLeft, Calendar, Clock, Search, MapPin, X } from 'lucide-react';

function resolverEfectivo(serv, sucursalId) {
  const basePrecio = Number(serv.precio || 0);
  const baseDur = Number(serv.duracionMin || 60);
  const listaSuc = Array.isArray(serv.sucursales) ? serv.sucursales : [];

  if (!sucursalId || sucursalId === 'todas') {
    return {
      precio: basePrecio,
      duracionMin: baseDur,
      disponible: serv.activo !== false,
      varia: Boolean(serv.overridesPorSucursal && Object.keys(serv.overridesPorSucursal).length > 0),
    };
  }

  const ov = serv.overridesPorSucursal?.[sucursalId] || null;
  const habilitado = listaSuc.length === 0 || listaSuc.includes(sucursalId);
  const disponible = serv.activo !== false && (ov && typeof ov.disponible === 'boolean' ? ov.disponible : habilitado);
  const precio = ov && Number(ov.precio) > 0 ? Number(ov.precio) : basePrecio;
  const duracionMin = ov && Number(ov.duracionMin) > 0 ? Number(ov.duracionMin) : baseDur;

  return { precio, duracionMin, disponible, varia: precio !== basePrecio || duracionMin !== baseDur };
}

export default function CategoryServicesPage() {
  const { categoriaCodigo } = useParams();
  const { sucursalesActivas } = useBranch();

  const [categoria, setCategoria] = useState(null);
  const [servicios, setServicios] = useState([]);
  const [paquetes, setPaquetes] = useState([]);
  const [paquetesHabilitados, setPaquetesHabilitados] = useState(true);

  const [busqueda, setBusqueda] = useState('');
  const [sucursalFiltro, setSucursalFiltro] = useState('todas');
  const [zonaFiltro, setZonaFiltro] = useState('todas');
  const [detalle, setDetalle] = useState(null);

  useEffect(() => {
    const u1 = onSnapshot(collection(db, 'categorias_servicios'), (snap) => {
      const found = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .find((c) => c.codigo === categoriaCodigo);
      setCategoria(found || null);
    });
    const u2 = onSnapshot(collection(db, 'servicios'), (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((s) => s.activo !== false && s.categoriaCodigo === categoriaCodigo)
        .sort((a, b) => a.nombre.localeCompare(b.nombre));
      setServicios(list);
    });
    const u3 = onSnapshot(doc(db, 'configuracion', 'general'), (snap) => {
      if (snap.exists()) setPaquetesHabilitados(snap.data().paquetesHabilitados !== false);
    });
    const u4 = onSnapshot(collection(db, 'paquetes_servicios'), (snap) => {
      setPaquetes(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => p.activo !== false));
    });
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [categoriaCodigo]);

  const tieneZonasTipo = useMemo(() => servicios.some((s) => Boolean(s.zonaTipo)), [servicios]);
  const sucMap = useMemo(() => new Map(sucursalesActivas.map((s) => [s.id, s.nombre])), [sucursalesActivas]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return servicios.filter((s) => {
      const ef = resolverEfectivo(s, sucursalFiltro);
      if (sucursalFiltro !== 'todas' && !ef.disponible) return false;
      if (zonaFiltro !== 'todas' && s.zonaTipo !== zonaFiltro) return false;
      if (q && !`${s.nombre} ${s.descripcion} ${s.beneficios || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [servicios, busqueda, sucursalFiltro, zonaFiltro]);

  return (
    <div className="container" style={{ padding: '2.5rem 1.5rem' }}>
      <Link
        to="/servicios"
        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: '#9F3E5E', fontWeight: 700, marginBottom: '1.25rem' }}
      >
        <ArrowLeft size={16} /> Volver a todas las categorías
      </Link>

      <div style={{ marginBottom: '1.75rem' }}>
        <h1 style={{ fontSize: 'clamp(1.9rem, 3.6vw, 2.5rem)', color: '#C46A86' }}>
          {categoria?.nombre || 'Servicios'}
        </h1>
        {categoria?.descripcion && (
          <p style={{ color: '#5A4550', maxWidth: '720px', marginTop: '0.35rem' }}>{categoria.descripcion}</p>
        )}
        <div style={{ fontSize: '0.8rem', color: '#8A6F7D', marginTop: '0.35rem' }}>
          Los precios y duraciones marcados [DEMO] son referenciales editables desde administración.
        </div>
      </div>

      {/* Buscador y filtro opcional por sucursal (por defecto «Todas») */}
      <div
        className="card-elegant"
        style={{
          padding: '1.2rem',
          marginBottom: '1.75rem',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '1rem',
          alignItems: 'end',
        }}
      >
        <div>
          <label style={{ display: 'block', fontSize: '0.83rem', fontWeight: 700, marginBottom: '0.3rem' }}>
            <Search size={14} style={{ verticalAlign: 'middle' }} /> Buscar por nombre
          </label>
          <input
            type="text"
            className="form-control"
            placeholder="Escribe el nombre del tratamiento..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.83rem', fontWeight: 700, marginBottom: '0.3rem' }}>
            <MapPin size={14} style={{ verticalAlign: 'middle' }} /> Filtrar por sucursal (opcional)
          </label>
          <select className="form-control" value={sucursalFiltro} onChange={(e) => setSucursalFiltro(e.target.value)}>
            <option value="todas">Todas las sucursales</option>
            {sucursalesActivas.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre} ({s.ciudad})
              </option>
            ))}
          </select>
        </div>

        {tieneZonasTipo && (
          <div>
            <label style={{ display: 'block', fontSize: '0.83rem', fontWeight: 700, marginBottom: '0.3rem' }}>
              Organizar por zona
            </label>
            <select className="form-control" value={zonaFiltro} onChange={(e) => setZonaFiltro(e.target.value)}>
              <option value="todas">Facial y corporal</option>
              <option value="facial">Zona facial</option>
              <option value="corporal">Zona corporal</option>
            </select>
          </div>
        )}
      </div>

      {/* Lista de tratamientos */}
      {filtrados.length === 0 ? (
        <div className="card-elegant" style={{ padding: '2.5rem', textAlign: 'center', color: '#6C525F' }}>
          No se encontraron tratamientos con los filtros seleccionados.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '1.6rem' }}>
          {filtrados.map((s) => {
            const ef = resolverEfectivo(s, sucursalFiltro);
            const sedesNombres = (s.sucursales || []).map((id) => sucMap.get(id) || id);
            const paqServ = paquetesHabilitados ? paquetes.filter((p) => p.servicioId === s.id) : [];

            return (
              <article key={s.id} className="card-elegant" style={{ padding: '1.35rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '0.9rem' }}>
                <div>
                  {/* Fotografía libre sin marco ni borde */}
                  <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.9rem' }}>
                    <FreeImage
                      src={s.imagen || '/trat_limpieza_facial.png'}
                      webpSrc={s.imagenWebp || null}
                      alt={s.nombre}
                      style={{ maxHeight: '170px', width: 'auto', margin: '0 auto' }}
                    />
                  </div>

                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.45rem' }}>
                    {s.zonaTipo && (
                      <span className="badge badge-mauve" style={{ fontSize: '0.73rem', textTransform: 'capitalize' }}>
                        Zona {s.zonaTipo}
                      </span>
                    )}
                    {ef.varia && sucursalFiltro !== 'todas' && (
                      <span className="badge badge-gold" style={{ fontSize: '0.73rem' }}>
                        Tarifa particular en esta sucursal
                      </span>
                    )}
                    {paqServ.length > 0 && (
                      <span className="badge badge-success" style={{ fontSize: '0.73rem' }}>
                        Disponible en paquete
                      </span>
                    )}
                  </div>

                  <h2 style={{ fontSize: '1.2rem', color: '#2C1622', marginBottom: '0.4rem' }}>{s.nombre}</h2>
                  <p style={{ fontSize: '0.88rem', color: '#5A4550', lineHeight: 1.55, marginBottom: '0.5rem' }}>
                    {s.descripcion}
                  </p>
                  {s.beneficios && (
                    <p style={{ fontSize: '0.84rem', color: '#6C525F', marginBottom: '0.5rem' }}>
                      <strong>Finalidad:</strong> {s.beneficios}
                    </p>
                  )}
                  {s.zonasIncluidas && (
                    <p style={{ fontSize: '0.82rem', color: '#9F3E5E', marginBottom: '0.5rem' }}>
                      <strong>Zonas incluidas:</strong> {s.zonasIncluidas}
                    </p>
                  )}
                  <div style={{ fontSize: '0.78rem', color: '#6C525F' }}>
                    <strong>Disponible en:</strong> {sedesNombres.join(', ') || 'Consultar sucursal'}
                  </div>
                </div>

                <div style={{ borderTop: '1px solid #FDF1F4', paddingTop: '0.85rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
                    <div>
                      <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#C46A86' }}>{formatBs(ef.precio)}</div>
                      <div style={{ fontSize: '0.8rem', color: '#6C525F', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={13} /> {ef.duracionMin} min aprox.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetalle({ ...s, _ef: ef, _sedes: sedesNombres, _paquetes: paqServ })}
                      style={{ fontSize: '0.84rem', color: '#926A08', fontWeight: 700, textDecoration: 'underline' }}
                    >
                      Ver detalle
                    </button>
                  </div>

                  <Link
                    to={`/reservar?servicioId=${s.id}${sucursalFiltro !== 'todas' ? `&sucursalId=${sucursalFiltro}` : ''}`}
                    className="btn-primary"
                    style={{ width: '100%', padding: '0.65rem', fontSize: '0.9rem' }}
                  >
                    <Calendar size={16} /> Reservar cita
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal detalle de tratamiento */}
      {detalle && (
        <div className="modal-backdrop" onClick={() => setDetalle(null)}>
          <div className="modal-content" style={{ padding: '1.8rem' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.9rem' }}>
              <h2 style={{ color: '#C46A86', fontSize: '1.45rem' }}>{detalle.nombre}</h2>
              <button type="button" onClick={() => setDetalle(null)} aria-label="Cerrar">
                <X size={20} color="#6C525F" />
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem' }}>
              <FreeImage src={detalle.imagen} webpSrc={detalle.imagenWebp} alt={detalle.nombre} style={{ maxHeight: '200px', width: 'auto' }} />
            </div>

            <p style={{ color: '#4A3B43', marginBottom: '0.7rem' }}>{detalle.descripcion}</p>
            {detalle.beneficios && (
              <p style={{ fontSize: '0.9rem', color: '#5A4550', marginBottom: '0.6rem' }}>
                <strong>Finalidad informativa:</strong> {detalle.beneficios}
              </p>
            )}
            {detalle.zonasIncluidas && (
              <p style={{ fontSize: '0.9rem', color: '#5A4550', marginBottom: '0.6rem' }}>
                <strong>Zonas incluidas:</strong> {detalle.zonasIncluidas}
              </p>
            )}
            <p style={{ fontSize: '0.86rem', color: '#6C525F', marginBottom: '0.6rem' }}>
              <strong>Atención:</strong> {detalle.personalNota || 'Servicio estético realizado por personal del centro estético.'}
            </p>
            <p style={{ fontSize: '0.86rem', color: '#6C525F', marginBottom: '0.9rem' }}>
              <strong>Sucursales:</strong> {detalle._sedes.join(', ')}
            </p>

            {detalle._paquetes?.length > 0 && (
              <div style={{ backgroundColor: '#FFF9F6', border: '1px solid #F6C6D3', borderRadius: '12px', padding: '0.85rem', marginBottom: '1rem' }}>
                <div style={{ fontWeight: 800, fontSize: '0.86rem', color: '#9F3E5E', marginBottom: '0.35rem' }}>
                  Paquetes de sesiones disponibles
                </div>
                {detalle._paquetes.map((pq) => (
                  <div key={pq.id} style={{ fontSize: '0.85rem', color: '#4A3B43' }}>
                    • {pq.nombre}: <strong>{formatBs(pq.precioPaquete)}</strong> ({pq.numeroSesiones} sesiones)
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}>
              <div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#C46A86' }}>{formatBs(detalle._ef.precio)}</div>
                <div style={{ fontSize: '0.82rem', color: '#6C525F' }}>{detalle._ef.duracionMin} minutos estimados</div>
              </div>
              <Link
                to={`/reservar?servicioId=${detalle.id}${sucursalFiltro !== 'todas' ? `&sucursalId=${sucursalFiltro}` : ''}`}
                className="btn-primary"
              >
                <Calendar size={16} /> Reservar cita
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
