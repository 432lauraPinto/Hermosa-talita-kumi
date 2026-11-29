import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db, callFn } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useBranch } from '../context/BranchContext';
import { extraerMensajeError, formatBs, formatFecha } from '../utils/format';
import FreeImage from '../components/FreeImage';
import { Search, X, Send, CheckCircle2 } from 'lucide-react';

const ETIQUETA_ESTADO_SOL = {
  recibida: { texto: 'Recibida', clase: 'badge badge-warning' },
  en_revision: { texto: 'En revisión', clase: 'badge badge-mauve' },
  confirmada: { texto: 'Confirmada', clase: 'badge badge-success' },
  lista_para_recoger: { texto: 'Lista para recoger', clase: 'badge badge-gold' },
  entregada: { texto: 'Entregada', clase: 'badge badge-success' },
  cancelada: { texto: 'Cancelada', clase: 'badge badge-danger' },
};

/**
 * Catálogo público de productos de venta (Módulo 10 — Partes A y B):
 * - 100% público sin requerir sesión
 * - Filtros opcionales dentro de la página (sin sucursal global)
 * - Disponibilidad derivada del inventario vendible (`disponibilidad_productos`)
 * - Solicitud de producto sin carrito, sin checkout y sin descuento de stock
 */
export default function ProductsPage() {
  const { user, mfaPending } = useAuth();
  const { sucursalesActivas } = useBranch();

  const [productos, setProductos] = useState([]);
  const [dispMap, setDispMap] = useState(new Map());
  const [misSolicitudes, setMisSolicitudes] = useState([]);
  const [loading, setLoading] = useState(true);

  const [busqueda, setBusqueda] = useState('');
  const [tipoFiltro, setTipoFiltro] = useState('todos');
  const [catFiltro, setCatFiltro] = useState('todas');
  const [marcaFiltro, setMarcaFiltro] = useState('todas');
  const [tratFiltro, setTratFiltro] = useState('todos');
  const [sucursalFiltro, setSucursalFiltro] = useState('todas');

  const [ficha, setFicha] = useState(null);
  const [solModal, setSolModal] = useState(null);
  const [solForm, setSolForm] = useState({ sucursalPreferida: 'villa-fatima', cantidad: 1, observaciones: '' });
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const u1 = onSnapshot(collection(db, 'productos'), (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) => p.activo !== false && p.publicado !== false)
        .sort((a, b) => a.nombre.localeCompare(b.nombre));
      setProductos(list);
      setLoading(false);
    });
    const u2 = onSnapshot(collection(db, 'disponibilidad_productos'), (snap) => {
      const map = new Map();
      snap.docs.forEach((d) => map.set(d.id, d.data()));
      setDispMap(map);
    });
    return () => {
      u1();
      u2();
    };
  }, []);

  useEffect(() => {
    if (!user?.uid || mfaPending) {
      setMisSolicitudes([]);
      return;
    }
    const q = query(collection(db, 'solicitudes_producto'), where('clienteId', '==', user.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.fechaCreacion?.toMillis?.() || 0) - (a.fechaCreacion?.toMillis?.() || 0));
        setMisSolicitudes(list);
      },
      (err) => {
        console.warn('[ProductsPage] Error leyendo solicitudes:', err.message);
      }
    );
    return () => unsub();
  }, [user?.uid, mfaPending]);

  const categorias = useMemo(() => Array.from(new Set(productos.map((p) => p.categoria).filter(Boolean))), [productos]);
  const marcas = useMemo(() => Array.from(new Set(productos.map((p) => p.marca).filter(Boolean))), [productos]);
  const tratamientosRel = useMemo(
    () => Array.from(new Set(productos.flatMap((p) => (Array.isArray(p.serviciosRelacionados) ? p.serviciosRelacionados : [])))).sort(),
    [productos]
  );

  const sucMap = useMemo(() => new Map(sucursalesActivas.map((s) => [s.id, s.nombre])), [sucursalesActivas]);

  function estadoDisponibilidad(prod) {
    const d = dispMap.get(prod.id);
    const mapa = d?.sucursalesDisponibles || {};
    const sedesConStock = Object.entries(mapa)
      .filter(([, ok]) => ok === true)
      .map(([id]) => id);
    const disponibleEnFiltro =
      sucursalFiltro === 'todas' ? sedesConStock.length > 0 : mapa[sucursalFiltro] === true;
    return { mapa, sedesConStock, disponible: disponibleEnFiltro };
  }

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return productos.filter((p) => {
      if (tipoFiltro !== 'todos' && p.tipo !== tipoFiltro) return false;
      if (catFiltro !== 'todas' && p.categoria !== catFiltro) return false;
      if (marcaFiltro !== 'todas' && p.marca !== marcaFiltro) return false;
      if (tratFiltro !== 'todos') {
        const rel = Array.isArray(p.serviciosRelacionados) ? p.serviciosRelacionados : [];
        if (!rel.includes(tratFiltro)) return false;
      }
      if (sucursalFiltro !== 'todas') {
        const d = dispMap.get(p.id);
        if (!d?.sucursalesDisponibles?.[sucursalFiltro]) return false;
      }
      if (q && !`${p.nombre} ${p.marca || ''} ${p.descripcion || ''} ${p.funcion || ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [productos, dispMap, busqueda, tipoFiltro, catFiltro, marcaFiltro, tratFiltro, sucursalFiltro]);

  async function enviarSolicitud(e) {
    e.preventDefault();
    if (!solModal) return;
    setEnviando(true);
    setError('');
    setMsg('');
    try {
      await callFn('crearSolicitudProducto', {
        sucursalPreferida: solForm.sucursalPreferida,
        items: [{ productoId: solModal.id, cantidad: Number(solForm.cantidad) }],
        observaciones: solForm.observaciones,
      });
      setMsg(
        `Solicitud enviada para "${solModal.nombre}". Recuerda que esta solicitud no realiza cobro ni reserva inventario; nuestro personal coordinará contigo.`
      );
      setSolModal(null);
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="container" style={{ padding: '2.5rem 1.5rem' }}>
      <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
        <span className="badge badge-gold">Catálogo público de cuidado facial y corporal</span>
        <h1 style={{ fontSize: 'clamp(2rem, 4vw, 2.6rem)', color: '#C46A86', marginTop: '0.45rem' }}>
          NUESTROS PRODUCTOS
        </h1>
        <p style={{ color: '#5A4550', maxWidth: '680px', margin: '0.45rem auto 0' }}>
          Consulta nuestra línea de productos cosméticos disponibles para venta presencial en sucursal. No realizamos
          cobros en línea: puedes enviar una solicitud para coordinar con nuestro personal.
        </p>
      </div>

      {error && (
        <div className="badge badge-danger" style={{ display: 'block', padding: '0.8rem 1rem', borderRadius: '12px', marginBottom: '1rem' }}>
          {error}
        </div>
      )}
      {msg && (
        <div className="badge badge-success" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.85rem 1rem', borderRadius: '12px', marginBottom: '1rem' }}>
          <CheckCircle2 size={18} /> {msg}
        </div>
      )}

      {/* Filtros locales opcionales */}
      <div
        className="card-elegant"
        style={{
          padding: '1.25rem',
          marginBottom: '1.75rem',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
          gap: '0.85rem',
          alignItems: 'end',
        }}
      >
        <div>
          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.25rem' }}>
            <Search size={13} style={{ verticalAlign: 'middle' }} /> Buscar
          </label>
          <input
            type="text"
            className="form-control"
            placeholder="Nombre o función..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{ padding: '0.55rem 0.8rem' }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.25rem' }}>Tipo</label>
          <select className="form-control" value={tipoFiltro} onChange={(e) => setTipoFiltro(e.target.value)} style={{ padding: '0.55rem 0.75rem' }}>
            <option value="todos">Facial y corporal</option>
            <option value="facial">Facial</option>
            <option value="corporal">Corporal</option>
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.25rem' }}>Categoría</label>
          <select className="form-control" value={catFiltro} onChange={(e) => setCatFiltro(e.target.value)} style={{ padding: '0.55rem 0.75rem' }}>
            <option value="todas">Todas</option>
            {categorias.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.25rem' }}>Marca</label>
          <select className="form-control" value={marcaFiltro} onChange={(e) => setMarcaFiltro(e.target.value)} style={{ padding: '0.55rem 0.75rem' }}>
            <option value="todas">Todas</option>
            {marcas.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.25rem' }}>Tratamiento relacionado</label>
          <select className="form-control" value={tratFiltro} onChange={(e) => setTratFiltro(e.target.value)} style={{ padding: '0.55rem 0.75rem' }}>
            <option value="todos">Todos</option>
            {tratamientosRel.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.25rem' }}>Sucursal (opcional)</label>
          <select className="form-control" value={sucursalFiltro} onChange={(e) => setSucursalFiltro(e.target.value)} style={{ padding: '0.55rem 0.75rem' }}>
            <option value="todas">Todas las sucursales</option>
            {sucursalesActivas.map((s) => (
              <option key={s.id} value={s.id}>{s.nombre}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Grilla de productos */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '2.5rem', color: '#6C525F' }}>Cargando catálogo de productos...</div>
      ) : filtrados.length === 0 ? (
        <div className="card-elegant" style={{ padding: '2.5rem', textAlign: 'center', color: '#6C525F' }}>
          No hay productos que coincidan con los filtros aplicados.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '1.5rem' }}>
          {filtrados.map((p) => {
            const disp = estadoDisponibilidad(p);
            const sedesTexto = disp.sedesConStock.map((id) => sucMap.get(id) || id);
            return (
              <article key={p.id} className="card-elegant" style={{ padding: '1.35rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '0.85rem' }}>
                <div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '0.85rem' }}>
                    <FreeImage
                      src={p.imagen || '/prod_serum_facial.png'}
                      webpSrc={p.imagenWebp || null}
                      alt={p.nombre}
                      style={{ maxHeight: '165px', width: 'auto' }}
                    />
                    {p.esProvisional && (
                      <span style={{ fontSize: '0.7rem', color: '#8A6F7D', marginTop: '0.25rem' }}>Imagen ilustrativa</span>
                    )}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.45rem' }}>
                    <span className="badge badge-mauve" style={{ fontSize: '0.73rem', textTransform: 'capitalize' }}>
                      {p.tipo || 'facial'}
                    </span>
                    <span className={disp.disponible ? 'badge badge-success' : 'badge badge-danger'} style={{ fontSize: '0.73rem' }}>
                      {disp.disponible ? 'Disponible' : 'Agotado'}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#926A08' }}>{p.marca || 'Marca pendiente'}</div>
                  <h2 style={{ fontSize: '1.15rem', color: '#2C1622', marginBottom: '0.35rem' }}>{p.nombre}</h2>
                  <p style={{ fontSize: '0.86rem', color: '#5A4550', lineHeight: 1.5, marginBottom: '0.5rem' }}>{p.descripcion}</p>

                  <div style={{ fontSize: '0.78rem', color: '#6C525F' }}>
                    <strong>Disponible en:</strong> {sedesTexto.length > 0 ? sedesTexto.join(', ') : 'Sin stock de venta actual'}
                  </div>
                </div>

                <div style={{ borderTop: '1px solid #FDF1F4', paddingTop: '0.85rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#C46A86' }}>
                      {p.precio ? formatBs(p.precio) : 'Consultar precio'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFicha({ ...p, _disp: disp, _sedes: sedesTexto })}
                      style={{ fontSize: '0.84rem', color: '#926A08', fontWeight: 700, textDecoration: 'underline' }}
                    >
                      Ver ficha
                    </button>
                  </div>

                  {user ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSolModal(p);
                        setSolForm({
                          sucursalPreferida:
                            (disp.sedesConStock[0]) || user.sucursalPreferida || sucursalesActivas[0]?.id || 'villa-fatima',
                          cantidad: 1,
                          observaciones: '',
                        });
                      }}
                      className="btn-primary"
                      style={{ width: '100%', padding: '0.62rem', fontSize: '0.88rem' }}
                    >
                      <Send size={15} /> Solicitar producto
                    </button>
                  ) : (
                    <Link to="/login" state={{ from: '/productos' }} className="btn-secondary" style={{ width: '100%', padding: '0.58rem', fontSize: '0.85rem' }}>
                      Inicia sesión para solicitar
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Mis solicitudes recientes (si el cliente está autenticado) */}
      {user && misSolicitudes.length > 0 && (
        <section style={{ marginTop: '3rem' }}>
          <h2 style={{ fontSize: '1.45rem', color: '#C46A86', marginBottom: '1rem' }}>Mis solicitudes de productos</h2>
          <div className="card-elegant" style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#FDF1F4', textAlign: 'left' }}>
                  <th style={{ padding: '0.75rem' }}>Fecha</th>
                  <th style={{ padding: '0.75rem' }}>Productos</th>
                  <th style={{ padding: '0.75rem' }}>Sucursal preferida</th>
                  <th style={{ padding: '0.75rem' }}>Estado</th>
                  <th style={{ padding: '0.75rem' }}>Nota del centro</th>
                </tr>
              </thead>
              <tbody>
                {misSolicitudes.map((s) => {
                  const est = ETIQUETA_ESTADO_SOL[s.estado] || { texto: s.estado, clase: 'badge' };
                  return (
                    <tr key={s.id} style={{ borderTop: '1px solid #F6C6D3' }}>
                      <td style={{ padding: '0.75rem' }}>{formatFecha(s.fechaStr)}</td>
                      <td style={{ padding: '0.75rem', fontWeight: 600 }}>
                        {(s.items || []).map((i) => `${i.productoNombre} × ${i.cantidad}`).join(', ')}
                      </td>
                      <td style={{ padding: '0.75rem' }}>{s.sucursalNombre}</td>
                      <td style={{ padding: '0.75rem' }}><span className={est.clase}>{est.texto}</span></td>
                      <td style={{ padding: '0.75rem', color: '#6C525F' }}>{s.notaStaff || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Modal Ficha del producto */}
      {ficha && (
        <div className="modal-backdrop" onClick={() => setFicha(null)}>
          <div className="modal-content" style={{ padding: '1.8rem' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.9rem' }}>
              <div>
                <span className="badge badge-gold">{ficha.marca}</span>{' '}
                <span className="badge badge-mauve" style={{ textTransform: 'capitalize' }}>{ficha.tipo}</span>
                <h2 style={{ color: '#C46A86', fontSize: '1.45rem', marginTop: '0.4rem' }}>{ficha.nombre}</h2>
              </div>
              <button type="button" onClick={() => setFicha(null)} aria-label="Cerrar">
                <X size={20} color="#6C525F" />
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem' }}>
              <FreeImage src={ficha.imagen} webpSrc={ficha.imagenWebp} alt={ficha.nombre} style={{ maxHeight: '190px', width: 'auto' }} />
            </div>

            <div style={{ display: 'grid', gap: '0.55rem', fontSize: '0.9rem', color: '#4A3B43', marginBottom: '1.2rem' }}>
              <div><strong>Categoría:</strong> {ficha.categoria}</div>
              <div><strong>Descripción:</strong> {ficha.descripcion}</div>
              <div><strong>Función / finalidad:</strong> {ficha.funcion || 'Cuidado cosmético'}</div>
              <div><strong>Instrucciones de uso:</strong> {ficha.instruccionesUso || 'No disponible'}</div>
              <div>
                <strong>Tratamientos relacionados (informativo):</strong>{' '}
                {Array.isArray(ficha.serviciosRelacionados) && ficha.serviciosRelacionados.length > 0
                  ? ficha.serviciosRelacionados.join(', ')
                  : 'No especificado'}
              </div>
              <div>
                <strong>Disponibilidad por sucursal:</strong>{' '}
                {ficha._sedes.length > 0 ? ficha._sedes.join(', ') : 'Agotado actualmente'}
              </div>
              <div>
                <strong>Precio publicado:</strong> <span style={{ color: '#C46A86', fontWeight: 800 }}>{formatBs(ficha.precio)}</span>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button type="button" onClick={() => setFicha(null)} className="btn-secondary">Cerrar</button>
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    const prod = ficha;
                    setFicha(null);
                    setSolModal(prod);
                  }}
                  className="btn-primary"
                >
                  Solicitar producto
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Solicitar producto (SIN compra web) */}
      {solModal && (
        <div className="modal-backdrop" onClick={() => setSolModal(null)}>
          <form onSubmit={enviarSolicitud} className="modal-content" style={{ padding: '1.8rem', display: 'grid', gap: '0.95rem' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ color: '#C46A86', fontSize: '1.4rem' }}>Solicitar producto</h2>
              <button type="button" onClick={() => setSolModal(null)} aria-label="Cerrar">
                <X size={20} color="#6C525F" />
              </button>
            </div>

            <div style={{ fontSize: '0.86rem', color: '#5A4550', backgroundColor: '#FFF9F6', padding: '0.75rem 0.9rem', borderRadius: '12px', border: '1px solid #F6C6D3' }}>
              <strong>{solModal.nombre}</strong> ({formatBs(solModal.precio)})<br />
              Esta solicitud <strong>no es una compra en línea</strong> ni reserva inventario. El personal de la sucursal
              te contactará para coordinar disponibilidad, entrega presencial y pago.
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.83rem', fontWeight: 700, marginBottom: '0.3rem' }}>Sucursal preferida</label>
                <select
                  className="form-control"
                  value={solForm.sucursalPreferida}
                  onChange={(e) => setSolForm({ ...solForm, sucursalPreferida: e.target.value })}
                >
                  {sucursalesActivas.map((s) => (
                    <option key={s.id} value={s.id}>{s.nombre} ({s.ciudad})</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.83rem', fontWeight: 700, marginBottom: '0.3rem' }}>Cantidad</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  required
                  className="form-control"
                  value={solForm.cantidad}
                  onChange={(e) => setSolForm({ ...solForm, cantidad: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.83rem', fontWeight: 700, marginBottom: '0.3rem' }}>Observaciones (opcional)</label>
              <textarea
                rows={2}
                className="form-control"
                placeholder="Horario preferido para contacto o consulta..."
                value={solForm.observaciones}
                onChange={(e) => setSolForm({ ...solForm, observaciones: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button type="button" onClick={() => setSolModal(null)} className="btn-secondary">Cancelar</button>
              <button type="submit" disabled={enviando} className="btn-primary">
                {enviando ? 'Enviando...' : 'Enviar solicitud'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
