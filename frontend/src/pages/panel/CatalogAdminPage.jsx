import React, { useEffect, useState } from 'react';
import { addDoc, collection, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db, callFn } from '../../firebase';
import { extraerMensajeError, formatBs } from '../../utils/format';
import { Save, Plus } from 'lucide-react';

export default function CatalogAdminPage() {
  const [tab, setTab] = useState('servicios');
  const [categorias, setCategorias] = useState([]);
  const [servicios, setServicios] = useState([]);
  const [promociones, setPromociones] = useState([]);
  const [productos, setProductos] = useState([]);
  const [sucursales, setSucursales] = useState([]);
  const [portada, setPortada] = useState([]);
  const [versiculos, setVersiculos] = useState([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const [nuevaCat, setNuevaCat] = useState({ codigo: '', nombre: '', descripcion: '', imagen: '/cat_facial.png', orden: 8 });
  const [nuevoServ, setNuevoServ] = useState({ nombre: '', categoriaCodigo: 'facial', precio: 150, duracionMin: 60, descripcion: '', beneficios: '' });
  const [nuevaPromo, setNuevaPromo] = useState({
    titulo: '',
    descripcion: '',
    precioHabitual: 200,
    precioPromocional: 150,
    vigencia: 'Vigente hasta el 31/12/2026',
    condiciones: 'Válido con reserva previa.',
    etiqueta: 'Promoción vigente',
    servicioId: '',
    destacada: false,
  });
  const [nuevoProd, setNuevoProd] = useState({
    nombre: '',
    marca: 'Línea Botánica Demo',
    categoria: 'Cuidado Facial',
    tipo: 'facial',
    funcion: '',
    instruccionesUso: 'No disponible',
    precio: 100,
    stockMinimo: 3,
  });
  const [nuevaPortada, setNuevaPortada] = useState({ imagenUrl: '/hero_chica_tratamiento_facial.png', alt: '', orden: 5, credito: 'Imagen provisional' });
  const [nuevoVers, setNuevoVers] = useState({
    referencia: '',
    version: 'Reina-Valera 1960 [PROVISIONAL – pendiente de verificación]',
    texto: '',
    reflexion: '',
    orden: 5,
  });

  useEffect(() => {
    const u0 = onSnapshot(collection(db, 'categorias_servicios'), (s) =>
      setCategorias(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.orden || 0) - (b.orden || 0)))
    );
    const u1 = onSnapshot(collection(db, 'servicios'), (s) =>
      setServicios(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.nombre.localeCompare(b.nombre)))
    );
    const u2 = onSnapshot(collection(db, 'promociones'), (s) => setPromociones(s.docs.map((d) => ({ id: d.id, ...d.data() }))));
    const u3 = onSnapshot(collection(db, 'productos'), (s) => setProductos(s.docs.map((d) => ({ id: d.id, ...d.data() }))));
    const u4 = onSnapshot(collection(db, 'sucursales'), (s) => setSucursales(s.docs.map((d) => ({ id: d.id, ...d.data() }))));
    const u5 = onSnapshot(collection(db, 'portada_imagenes'), (s) =>
      setPortada(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.orden || 0) - (b.orden || 0)))
    );
    const u6 = onSnapshot(collection(db, 'versiculos'), (s) =>
      setVersiculos(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.orden || 0) - (b.orden || 0)))
    );
    return () => {
      u0(); u1(); u2(); u3(); u4(); u5(); u6();
    };
  }, []);

  async function guardarDoc(col, id, payload, okMsg) {
    setError('');
    setMsg('');
    try {
      await updateDoc(doc(db, col, id), payload);
      setMsg(okMsg);
    } catch (err) {
      setError(extraerMensajeError(err));
    }
  }

  async function crearCategoria(e) {
    e.preventDefault();
    setError(''); setMsg('');
    try {
      await addDoc(collection(db, 'categorias_servicios'), {
        ...nuevaCat,
        codigo: nuevaCat.codigo.trim().toLowerCase().replace(/\s+/g, '-'),
        orden: Number(nuevaCat.orden),
        activa: true,
      });
      setNuevaCat({ codigo: '', nombre: '', descripcion: '', imagen: '/cat_facial.png', orden: categorias.length + 2 });
      setMsg('Categoría de servicio agregada.');
    } catch (err) {
      setError(extraerMensajeError(err));
    }
  }

  async function crearServicio(e) {
    e.preventDefault();
    setError(''); setMsg('');
    try {
      const cat = categorias.find((c) => c.codigo === nuevoServ.categoriaCodigo);
      await addDoc(collection(db, 'servicios'), {
        ...nuevoServ,
        categoria: cat?.nombre || nuevoServ.categoriaCodigo,
        precio: Number(nuevoServ.precio),
        duracionMin: Number(nuevoServ.duracionMin),
        sucursales: sucursales.map((s) => s.id),
        overridesPorSucursal: {},
        personalNota: 'Servicio estético realizado por personal del centro estético.',
        imagen: '/trat_limpieza_facial.png',
        imagenWebp: '/trat_limpieza_facial.webp',
        activo: true,
        destacado: false,
      });
      setNuevoServ({ nombre: '', categoriaCodigo: 'facial', precio: 150, duracionMin: 60, descripcion: '', beneficios: '' });
      setMsg('Tratamiento agregado al catálogo.');
    } catch (err) {
      setError(extraerMensajeError(err));
    }
  }

  async function crearPromocionServidor(e) {
    e.preventDefault();
    setError(''); setMsg('');
    try {
      const res = await callFn('guardarPromocion', {
        ...nuevaPromo,
        precioHabitual: Number(nuevaPromo.precioHabitual),
        precioPromocional: Number(nuevaPromo.precioPromocional),
        servicioId: nuevaPromo.servicioId || null,
        activa: true,
      });
      setMsg(`Promoción global guardada con -${res.porcentajeDescuento}% calculado en servidor.`);
      setNuevaPromo({
        titulo: '',
        descripcion: '',
        precioHabitual: 200,
        precioPromocional: 150,
        vigencia: 'Vigente hasta el 31/12/2026',
        condiciones: 'Válido con reserva previa.',
        etiqueta: 'Promoción vigente',
        servicioId: '',
        destacada: false,
      });
    } catch (err) {
      setError(extraerMensajeError(err));
    }
  }

  async function alternarPromo(p) {
    setError(''); setMsg('');
    try {
      await callFn('guardarPromocion', {
        promocionId: p.id,
        titulo: p.titulo,
        descripcion: p.descripcion,
        precioHabitual: p.precioHabitual,
        precioPromocional: p.precioPromocional,
        vigencia: p.vigencia,
        condiciones: p.condiciones || '',
        servicioId: p.servicioId || null,
        etiqueta: p.etiqueta || 'Promoción vigente',
        imagen: p.imagen,
        imagenWebp: p.imagenWebp,
        destacada: Boolean(p.destacada),
        activa: p.activa === false,
      });
      setMsg(`Estado de "${p.titulo}" actualizado.`);
    } catch (err) {
      setError(extraerMensajeError(err));
    }
  }

  async function crearProducto(e) {
    e.preventDefault();
    setError(''); setMsg('');
    try {
      await addDoc(collection(db, 'productos'), {
        ...nuevoProd,
        precio: Number(nuevoProd.precio),
        stockMinimo: Number(nuevoProd.stockMinimo),
        descripcion: nuevoProd.funcion || 'Producto cosmético de cuidado personal.',
        serviciosRelacionados: [],
        imagen: '/prod_serum_facial.png',
        imagenWebp: '/prod_serum_facial.webp',
        esProvisional: true,
        publicado: true,
        activo: true,
      });
      setMsg('Producto agregado al catálogo.');
    } catch (err) {
      setError(extraerMensajeError(err));
    }
  }

  async function crearPortadaImg(e) {
    e.preventDefault();
    setError(''); setMsg('');
    try {
      await addDoc(collection(db, 'portada_imagenes'), {
        ...nuevaPortada,
        orden: Number(nuevaPortada.orden),
        activa: true,
        esProvisional: true,
      });
      setNuevaPortada({ imagenUrl: '/hero_chica_tratamiento_facial.png', alt: '', orden: portada.length + 2, credito: 'Imagen provisional' });
      setMsg('Imagen agregada a la portada crossfade.');
    } catch (err) {
      setError(extraerMensajeError(err));
    }
  }

  async function crearVersiculo(e) {
    e.preventDefault();
    setError(''); setMsg('');
    try {
      await addDoc(collection(db, 'versiculos'), {
        ...nuevoVers,
        orden: Number(nuevoVers.orden),
        activo: true,
        esProvisional: nuevoVers.version.includes('PROVISIONAL'),
      });
      setNuevoVers({
        referencia: '',
        version: 'Reina-Valera 1960 [PROVISIONAL – pendiente de verificación]',
        texto: '',
        reflexion: '',
        orden: versiculos.length + 2,
      });
      setMsg('Versículo guardado.');
    } catch (err) {
      setError(extraerMensajeError(err));
    }
  }

  const TABS = [
    { id: 'servicios', label: 'Servicios' },
    { id: 'categorias', label: 'Categorías' },
    { id: 'promociones', label: 'Promociones globales' },
    { id: 'productos', label: 'Productos' },
    { id: 'portada', label: 'Portada crossfade' },
    { id: 'versiculos', label: 'Versículos' },
    { id: 'horarios', label: 'Horarios' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={tab === t.id ? 'btn-primary' : 'btn-secondary'}
            style={{ padding: '0.48rem 0.95rem', fontSize: '0.84rem' }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <div className="badge badge-danger" style={{ display: 'block', padding: '0.8rem 1rem', borderRadius: '12px' }}>{error}</div>}
      {msg && <div className="badge badge-success" style={{ display: 'block', padding: '0.8rem 1rem', borderRadius: '12px' }}>{msg}</div>}

      {/* SERVICIOS */}
      {tab === 'servicios' && (
        <>
          <form onSubmit={crearServicio} className="card-elegant" style={{ padding: '1.25rem', display: 'grid', gap: '0.75rem' }}>
            <h3 style={{ color: '#C46A86' }}><Plus size={16} style={{ verticalAlign: 'middle' }} /> Nuevo servicio</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.65rem' }}>
              <input required className="form-control" placeholder="Nombre del tratamiento" value={nuevoServ.nombre} onChange={(e) => setNuevoServ({ ...nuevoServ, nombre: e.target.value })} />
              <select className="form-control" value={nuevoServ.categoriaCodigo} onChange={(e) => setNuevoServ({ ...nuevoServ, categoriaCodigo: e.target.value })}>
                {categorias.map((c) => <option key={c.id} value={c.codigo}>{c.nombre}</option>)}
              </select>
              <input required type="number" step="0.01" className="form-control" placeholder="Precio Bs" value={nuevoServ.precio} onChange={(e) => setNuevoServ({ ...nuevoServ, precio: e.target.value })} />
              <input required type="number" className="form-control" placeholder="Duración min" value={nuevoServ.duracionMin} onChange={(e) => setNuevoServ({ ...nuevoServ, duracionMin: e.target.value })} />
            </div>
            <input className="form-control" placeholder="Descripción breve y prudente" value={nuevoServ.descripcion} onChange={(e) => setNuevoServ({ ...nuevoServ, descripcion: e.target.value })} />
            <input className="form-control" placeholder="Finalidad / beneficios informativos" value={nuevoServ.beneficios} onChange={(e) => setNuevoServ({ ...nuevoServ, beneficios: e.target.value })} />
            <div><button type="submit" className="btn-primary" style={{ padding: '0.55rem 1.2rem' }}>Agregar servicio</button></div>
          </form>

          <div className="card-elegant" style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#FDF1F4', textAlign: 'left' }}>
                  <th style={{ padding: '0.7rem' }}>Servicio ({servicios.length})</th>
                  <th style={{ padding: '0.7rem' }}>Categoría</th>
                  <th style={{ padding: '0.7rem' }}>Precio base (Bs)</th>
                  <th style={{ padding: '0.7rem' }}>Duración</th>
                  <th style={{ padding: '0.7rem' }}>Estado</th>
                </tr>
              </thead>
              <tbody>
                {servicios.map((s) => (
                  <tr key={s.id} style={{ borderTop: '1px solid #F6C6D3' }}>
                    <td style={{ padding: '0.65rem', fontWeight: 700 }}>{s.nombre}</td>
                    <td style={{ padding: '0.65rem' }}>{s.categoria}</td>
                    <td style={{ padding: '0.65rem' }}>
                      <input
                        type="number"
                        step="0.01"
                        defaultValue={s.precio}
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v !== s.precio) guardarDoc('servicios', s.id, { precio: v }, `Precio de ${s.nombre} actualizado a ${formatBs(v)}.`);
                        }}
                        className="form-control"
                        style={{ width: '105px', padding: '0.3rem 0.5rem' }}
                      />
                    </td>
                    <td style={{ padding: '0.65rem' }}>{s.duracionMin} min</td>
                    <td style={{ padding: '0.65rem' }}>
                      <button
                        type="button"
                        onClick={() => guardarDoc('servicios', s.id, { activo: s.activo === false }, `Estado de ${s.nombre} actualizado.`)}
                        className={s.activo !== false ? 'badge badge-success' : 'badge badge-danger'}
                        style={{ cursor: 'pointer' }}
                      >
                        {s.activo !== false ? 'Activo' : 'Inactivo'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* CATEGORÍAS DINÁMICAS */}
      {tab === 'categorias' && (
        <>
          <form onSubmit={crearCategoria} className="card-elegant" style={{ padding: '1.25rem', display: 'grid', gap: '0.75rem' }}>
            <h3 style={{ color: '#C46A86' }}>Nueva categoría de servicios</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.65rem' }}>
              <input required className="form-control" placeholder="Código slug (ej: manos-pies)" value={nuevaCat.codigo} onChange={(e) => setNuevaCat({ ...nuevaCat, codigo: e.target.value })} />
              <input required className="form-control" placeholder="Nombre visible" value={nuevaCat.nombre} onChange={(e) => setNuevaCat({ ...nuevaCat, nombre: e.target.value })} />
              <input required className="form-control" placeholder="Ruta imagen local (/cat_...png)" value={nuevaCat.imagen} onChange={(e) => setNuevaCat({ ...nuevaCat, imagen: e.target.value })} />
              <input required type="number" className="form-control" placeholder="Orden" value={nuevaCat.orden} onChange={(e) => setNuevaCat({ ...nuevaCat, orden: e.target.value })} />
            </div>
            <input required className="form-control" placeholder="Descripción" value={nuevaCat.descripcion} onChange={(e) => setNuevaCat({ ...nuevaCat, descripcion: e.target.value })} />
            <div><button type="submit" className="btn-primary" style={{ padding: '0.5rem 1.1rem' }}>Guardar categoría</button></div>
          </form>

          <div style={{ display: 'grid', gap: '0.75rem' }}>
            {categorias.map((c) => (
              <div key={c.id} className="card-elegant" style={{ padding: '1rem 1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <div>
                  <strong>#{c.orden} {c.nombre}</strong> <span style={{ fontSize: '0.8rem', color: '#6C525F' }}>({c.codigo})</span>
                  <div style={{ fontSize: '0.85rem', color: '#6C525F' }}>{c.descripcion}</div>
                </div>
                <button
                  type="button"
                  onClick={() => guardarDoc('categorias_servicios', c.id, { activa: c.activa === false }, `Categoría ${c.nombre} actualizada.`)}
                  className={c.activa !== false ? 'badge badge-success' : 'badge badge-danger'}
                >
                  {c.activa !== false ? 'Activa' : 'Inactiva'}
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {/* PROMOCIONES GLOBALES (porcentaje calculado por servidor) */}
      {tab === 'promociones' && (
        <>
          <form onSubmit={crearPromocionServidor} className="card-elegant" style={{ padding: '1.25rem', display: 'grid', gap: '0.75rem' }}>
            <h3 style={{ color: '#C46A86' }}>Nueva promoción global (descuento calculado en servidor)</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.65rem' }}>
              <input required className="form-control" placeholder="Título" value={nuevaPromo.titulo} onChange={(e) => setNuevaPromo({ ...nuevaPromo, titulo: e.target.value })} />
              <input required type="number" step="0.01" className="form-control" placeholder="Precio habitual Bs" value={nuevaPromo.precioHabitual} onChange={(e) => setNuevaPromo({ ...nuevaPromo, precioHabitual: e.target.value })} />
              <input required type="number" step="0.01" className="form-control" placeholder="Precio promocional Bs" value={nuevaPromo.precioPromocional} onChange={(e) => setNuevaPromo({ ...nuevaPromo, precioPromocional: e.target.value })} />
              <input required className="form-control" placeholder="Vigencia" value={nuevaPromo.vigencia} onChange={(e) => setNuevaPromo({ ...nuevaPromo, vigencia: e.target.value })} />
            </div>
            <input required className="form-control" placeholder="Descripción breve (sin mencionar sucursales)" value={nuevaPromo.descripcion} onChange={(e) => setNuevaPromo({ ...nuevaPromo, descripcion: e.target.value })} />
            <input className="form-control" placeholder="Condiciones" value={nuevaPromo.condiciones} onChange={(e) => setNuevaPromo({ ...nuevaPromo, condiciones: e.target.value })} />
            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <select className="form-control" style={{ maxWidth: '280px' }} value={nuevaPromo.servicioId} onChange={(e) => setNuevaPromo({ ...nuevaPromo, servicioId: e.target.value })}>
                <option value="">Servicio vinculado (opcional)</option>
                {servicios.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
              </select>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.86rem' }}>
                <input type="checkbox" checked={nuevaPromo.destacada} onChange={(e) => setNuevaPromo({ ...nuevaPromo, destacada: e.target.checked })} />
                Mostrar como promoción principal
              </label>
            </div>
            <div><button type="submit" className="btn-primary" style={{ padding: '0.55rem 1.2rem' }}>Guardar promoción global</button></div>
          </form>

          <div style={{ display: 'grid', gap: '0.75rem' }}>
            {promociones.map((p) => (
              <div key={p.id} className="card-elegant" style={{ padding: '1rem 1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontWeight: 800 }}>
                    {p.titulo}{' '}
                    <span className="badge badge-mauve">-{p.porcentajeDescuento}%</span>{' '}
                    <span className="badge badge-gold">{formatBs(p.precioPromocional)}</span>
                  </div>
                  <div style={{ fontSize: '0.85rem', color: '#6C525F' }}>
                    Habitual: {formatBs(p.precioHabitual)} • {p.vigencia}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => alternarPromo(p)}
                  className={p.activa !== false ? 'badge badge-success' : 'badge badge-danger'}
                >
                  {p.activa !== false ? 'Activa' : 'Pausada'}
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {/* PRODUCTOS */}
      {tab === 'productos' && (
        <>
          <form onSubmit={crearProducto} className="card-elegant" style={{ padding: '1.25rem', display: 'grid', gap: '0.75rem' }}>
            <h3 style={{ color: '#C46A86' }}>Nuevo producto de venta</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.65rem' }}>
              <input required className="form-control" placeholder="Nombre del producto" value={nuevoProd.nombre} onChange={(e) => setNuevoProd({ ...nuevoProd, nombre: e.target.value })} />
              <input required className="form-control" placeholder="Marca" value={nuevoProd.marca} onChange={(e) => setNuevoProd({ ...nuevoProd, marca: e.target.value })} />
              <select className="form-control" value={nuevoProd.tipo} onChange={(e) => setNuevoProd({ ...nuevoProd, tipo: e.target.value })}>
                <option value="facial">Facial</option>
                <option value="corporal">Corporal</option>
              </select>
              <input required type="number" step="0.01" className="form-control" placeholder="Precio Bs" value={nuevoProd.precio} onChange={(e) => setNuevoProd({ ...nuevoProd, precio: e.target.value })} />
              <input required type="number" className="form-control" placeholder="Stock mínimo" value={nuevoProd.stockMinimo} onChange={(e) => setNuevoProd({ ...nuevoProd, stockMinimo: e.target.value })} />
            </div>
            <input className="form-control" placeholder="Función / finalidad" value={nuevoProd.funcion} onChange={(e) => setNuevoProd({ ...nuevoProd, funcion: e.target.value })} />
            <input className="form-control" placeholder="Instrucciones de uso verificadas (o 'No disponible')" value={nuevoProd.instruccionesUso} onChange={(e) => setNuevoProd({ ...nuevoProd, instruccionesUso: e.target.value })} />
            <div><button type="submit" className="btn-primary" style={{ padding: '0.55rem 1.2rem' }}>Agregar producto</button></div>
          </form>

          <div className="card-elegant" style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#FDF1F4', textAlign: 'left' }}>
                  <th style={{ padding: '0.7rem' }}>Producto</th>
                  <th style={{ padding: '0.7rem' }}>Tipo / Marca</th>
                  <th style={{ padding: '0.7rem' }}>Precio (Bs)</th>
                  <th style={{ padding: '0.7rem' }}>Publicación</th>
                </tr>
              </thead>
              <tbody>
                {productos.map((p) => (
                  <tr key={p.id} style={{ borderTop: '1px solid #F6C6D3' }}>
                    <td style={{ padding: '0.7rem', fontWeight: 700 }}>{p.nombre}</td>
                    <td style={{ padding: '0.7rem' }}>{p.tipo} • {p.marca}</td>
                    <td style={{ padding: '0.7rem' }}>
                      <input
                        type="number"
                        step="0.01"
                        defaultValue={p.precio}
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v !== p.precio) guardarDoc('productos', p.id, { precio: v }, `Precio de ${p.nombre} actualizado.`);
                        }}
                        className="form-control"
                        style={{ width: '105px', padding: '0.3rem 0.5rem' }}
                      />
                    </td>
                    <td style={{ padding: '0.7rem' }}>
                      <button
                        type="button"
                        onClick={() => guardarDoc('productos', p.id, { publicado: p.publicado === false }, `Publicación de ${p.nombre} actualizada.`)}
                        className={p.publicado !== false ? 'badge badge-success' : 'badge badge-danger'}
                      >
                        {p.publicado !== false ? 'Publicado' : 'Oculto'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* PORTADA IMÁGENES CROSSFADE */}
      {tab === 'portada' && (
        <>
          <form onSubmit={crearPortadaImg} className="card-elegant" style={{ padding: '1.25rem', display: 'grid', gap: '0.75rem' }}>
            <h3 style={{ color: '#C46A86' }}>Agregar fotografía a la portada (crossfade)</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.65rem' }}>
              <input required className="form-control" placeholder="Ruta local (/hero_...png)" value={nuevaPortada.imagenUrl} onChange={(e) => setNuevaPortada({ ...nuevaPortada, imagenUrl: e.target.value })} />
              <input required className="form-control" placeholder="Texto alternativo (accesibilidad)" value={nuevaPortada.alt} onChange={(e) => setNuevaPortada({ ...nuevaPortada, alt: e.target.value })} />
              <input required type="number" className="form-control" placeholder="Orden" value={nuevaPortada.orden} onChange={(e) => setNuevaPortada({ ...nuevaPortada, orden: e.target.value })} />
            </div>
            <div><button type="submit" className="btn-primary" style={{ padding: '0.5rem 1.1rem' }}>Agregar a portada</button></div>
          </form>

          <div style={{ display: 'grid', gap: '0.75rem' }}>
            {portada.map((img) => (
              <div key={img.id} className="card-elegant" style={{ padding: '0.9rem 1.2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <div>
                  <strong>#{img.orden} {img.imagenUrl}</strong>
                  <div style={{ fontSize: '0.84rem', color: '#6C525F' }}>{img.alt}</div>
                </div>
                <button
                  type="button"
                  onClick={() => guardarDoc('portada_imagenes', img.id, { activa: img.activa === false }, 'Estado de imagen de portada actualizado.')}
                  className={img.activa !== false ? 'badge badge-success' : 'badge badge-danger'}
                >
                  {img.activa !== false ? 'Activa' : 'Oculta'}
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {/* VERSÍCULOS BÍBLICOS */}
      {tab === 'versiculos' && (
        <>
          <form onSubmit={crearVersiculo} className="card-elegant" style={{ padding: '1.25rem', display: 'grid', gap: '0.75rem' }}>
            <h3 style={{ color: '#C46A86' }}>Agregar versículo y reflexión</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr 100px', gap: '0.65rem' }}>
              <input required className="form-control" placeholder="Referencia (ej: Salmos 139:14)" value={nuevoVers.referencia} onChange={(e) => setNuevoVers({ ...nuevoVers, referencia: e.target.value })} />
              <input required className="form-control" placeholder="Versión bíblica oficial" value={nuevoVers.version} onChange={(e) => setNuevoVers({ ...nuevoVers, version: e.target.value })} />
              <input required type="number" className="form-control" placeholder="Orden" value={nuevoVers.orden} onChange={(e) => setNuevoVers({ ...nuevoVers, orden: e.target.value })} />
            </div>
            <textarea required rows={2} className="form-control" placeholder="Texto bíblico verificado de la versión elegida" value={nuevoVers.texto} onChange={(e) => setNuevoVers({ ...nuevoVers, texto: e.target.value })} />
            <input required className="form-control" placeholder="Mensaje reflexivo (separado del versículo)" value={nuevoVers.reflexion} onChange={(e) => setNuevoVers({ ...nuevoVers, reflexion: e.target.value })} />
            <div><button type="submit" className="btn-primary" style={{ padding: '0.5rem 1.1rem' }}>Guardar versículo</button></div>
          </form>

          <div style={{ display: 'grid', gap: '0.75rem' }}>
            {versiculos.map((v) => (
              <div key={v.id} className="card-elegant" style={{ padding: '1rem 1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
                <div style={{ maxWidth: '680px' }}>
                  <strong>#{v.orden} {v.referencia}</strong> <span style={{ fontSize: '0.8rem', color: '#926A08' }}>({v.version})</span>
                  <div style={{ fontStyle: 'italic', fontSize: '0.9rem', marginTop: '0.25rem' }}>«{v.texto}»</div>
                  <div style={{ fontSize: '0.84rem', color: '#6C525F', marginTop: '0.2rem' }}>Reflexión: {v.reflexion}</div>
                </div>
                <button
                  type="button"
                  onClick={() => guardarDoc('versiculos', v.id, { activo: v.activo === false }, `Versículo ${v.referencia} actualizado.`)}
                  className={v.activo !== false ? 'badge badge-success' : 'badge badge-danger'}
                >
                  {v.activo !== false ? 'Activo' : 'Inactivo'}
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {/* HORARIOS DE SUCURSALES */}
      {tab === 'horarios' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1rem' }}>
          {sucursales.map((s) => (
            <SucursalHorarioCard key={s.id} sucursal={s} onSave={(payload) => guardarDoc('sucursales', s.id, payload, `Horario de ${s.nombre} guardado.`)} />
          ))}
        </div>
      )}
    </div>
  );
}

function SucursalHorarioCard({ sucursal, onSave }) {
  const [apertura, setApertura] = useState(sucursal.horario?.apertura || '08:30');
  const [cierre, setCierre] = useState(sucursal.horario?.cierre || '19:30');
  const [slotMin, setSlotMin] = useState(sucursal.horario?.slotMin || 30);
  const [capacidad, setCapacidad] = useState(sucursal.capacidad || 2);

  return (
    <div className="card-elegant" style={{ padding: '1.25rem', display: 'grid', gap: '0.75rem' }}>
      <h3 style={{ color: '#C46A86' }}>{sucursal.nombre} ({sucursal.ciudad})</h3>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
        <div>
          <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Apertura</label>
          <input type="time" className="form-control" value={apertura} onChange={(e) => setApertura(e.target.value)} />
        </div>
        <div>
          <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Cierre</label>
          <input type="time" className="form-control" value={cierre} onChange={(e) => setCierre(e.target.value)} />
        </div>
        <div>
          <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Slot (min)</label>
          <input type="number" min={15} step={15} className="form-control" value={slotMin} onChange={(e) => setSlotMin(Number(e.target.value))} />
        </div>
        <div>
          <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Capacidad</label>
          <input type="number" min={1} max={10} className="form-control" value={capacidad} onChange={(e) => setCapacidad(Number(e.target.value))} />
        </div>
      </div>
      <button
        type="button"
        onClick={() =>
          onSave({
            capacidad: Number(capacidad),
            horario: {
              ...(sucursal.horario || {}),
              apertura,
              cierre,
              slotMin: Number(slotMin),
            },
          })
        }
        className="btn-secondary"
        style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}
      >
        <Save size={15} /> Guardar horario
      </button>
    </div>
  );
}
