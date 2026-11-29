/**
 * Script de datos iniciales (seed) idempotente para HERMOSA TALITA KUMI.
 * Ejecuta contra los emuladores locales de Firebase (Auth 9099 y Firestore 8080).
 *
 * Incluye:
 * - 4 sucursales oficiales (capacidad: 2 integrantes de personal simultáneos)
 * - 6 usuarios demo (1 admin, 4 encargados por sede, 1 cliente demo)
 * - 4 imágenes de portada crossfade (`portada_imagenes`)
 * - 4 versículos bíblicos RVR1960 [PROVISIONAL – pendiente de verificación] (`versiculos`)
 * - 7 categorías dinámicas (`categorias_servicios`) y 56 tratamientos (`servicios`)
 * - Configuración de paquetes (`configuracion/general`, `paquetes_servicios`)
 * - 3 promociones globales SIN mención de sucursales (`promociones`, `%` calculado)
 * - Marcas, categorías y 8 productos cosméticos de venta (`productos`, `inventario`, `disponibilidad_productos`)
 * - FAQ sin terminología médica
 */

process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';

const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const { repartirCuotas } = require('../functions/src/lib/money');
const { ahoraBolivia, sumarDias } = require('../functions/src/lib/time');
const { calcularPorcentajeDescuento } = require('../functions/src/lib/domain');

const PROJECT_ID = 'demo-hermosa-talita-kumi';

if (getApps().length === 0) {
  initializeApp({ projectId: PROJECT_ID });
}

const db = getFirestore();
const auth = getAuth();

const SUCURSALES_IDS = ['villa-fatima', 'upea', 'ceja', 'max-paredes'];

const SUCURSALES = [
  {
    id: 'villa-fatima',
    nombre: 'Villa Fátima',
    ciudad: 'La Paz',
    direccion: 'Zona Villa Fátima, Av. Las Américas (referencial [DEMO])',
    referencia: 'A media cuadra de la Plaza Villarroel',
    whatsapp: '+591 77197857',
    googleMapsUrl: 'https://maps.google.com/?q=-16.4862,-68.1182',
    mapEmbedUrl: 'https://maps.google.com/maps?q=-16.4862,-68.1182&z=16&output=embed',
    horario: { apertura: '08:30', cierre: '19:30', dias: [1, 2, 3, 4, 5, 6], slotMin: 30, diasCerrados: [] },
    capacidad: 2,
    activa: true,
  },
  {
    id: 'upea',
    nombre: 'UPEA – El Alto',
    ciudad: 'El Alto',
    direccion: 'Zona Villa Esperanza, Av. Sucre A (referencial [DEMO])',
    referencia: 'A pasos del campus principal de la UPEA',
    whatsapp: '+591 79688750',
    googleMapsUrl: 'https://maps.google.com/?q=-16.4925,-68.1942',
    mapEmbedUrl: 'https://maps.google.com/maps?q=-16.4925,-68.1942&z=16&output=embed',
    horario: { apertura: '08:30', cierre: '19:30', dias: [1, 2, 3, 4, 5, 6], slotMin: 30, diasCerrados: [] },
    capacidad: 2,
    activa: true,
  },
  {
    id: 'ceja',
    nombre: 'Ceja – El Alto',
    ciudad: 'El Alto',
    direccion: 'Zona Ceja, Av. 6 de Marzo y Calle 2 (referencial [DEMO])',
    referencia: 'A dos cuadras del distribuidor de la Ceja',
    whatsapp: '+591 76230119',
    googleMapsUrl: 'https://maps.google.com/?q=-16.5056,-68.1633',
    mapEmbedUrl: 'https://maps.google.com/maps?q=-16.5056,-68.1633&z=16&output=embed',
    horario: { apertura: '08:30', cierre: '19:30', dias: [1, 2, 3, 4, 5, 6], slotMin: 30, diasCerrados: [] },
    capacidad: 2,
    activa: true,
  },
  {
    id: 'max-paredes',
    nombre: 'Max Paredes',
    ciudad: 'La Paz',
    direccion: 'Zona Max Paredes, Av. Buenos Aires (referencial [DEMO])',
    referencia: 'Cerca de la galería comercial Max Paredes',
    whatsapp: '+591 77197857',
    googleMapsUrl: 'https://maps.google.com/?q=-16.4998,-68.1435',
    mapEmbedUrl: 'https://maps.google.com/maps?q=-16.4998,-68.1435&z=16&output=embed',
    horario: { apertura: '08:30', cierre: '19:30', dias: [1, 2, 3, 4, 5, 6], slotMin: 30, diasCerrados: [] },
    capacidad: 2,
    activa: true,
  },
];

const USUARIOS = [
  { uid: 'admin-htk', email: 'admin@talitakumi.com', password: 'Admin123!', nombre: 'Directora General HTK', telefono: '+591 77197857', role: 'admin', sucursales: [] },
  { uid: 'encargado-villa-fatima', email: 'encargado.villafatima@talitakumi.com', password: 'Encargado123!', nombre: 'Encargada Villa Fátima', telefono: '+591 77197857', role: 'encargado', sucursales: ['villa-fatima'] },
  { uid: 'encargado-upea', email: 'encargado.upea@talitakumi.com', password: 'Encargado123!', nombre: 'Encargada UPEA', telefono: '+591 79688750', role: 'encargado', sucursales: ['upea'] },
  { uid: 'encargado-ceja', email: 'encargado.ceja@talitakumi.com', password: 'Encargado123!', nombre: 'Encargada Ceja', telefono: '+591 76230119', role: 'encargado', sucursales: ['ceja'] },
  { uid: 'encargado-max-paredes', email: 'encargado.maxparedes@talitakumi.com', password: 'Encargado123!', nombre: 'Encargada Max Paredes', telefono: '+591 77197857', role: 'encargado', sucursales: ['max-paredes'] },
  { uid: 'cliente-demo', email: 'cliente@talitakumi.com', password: 'Cliente123!', nombre: 'María González', telefono: '+591 71122334', role: 'cliente', sucursales: [] },
];

const PORTADA_IMAGENES = [
  {
    id: 'portada-1',
    imagenUrl: '/hero_chica_tratamiento_facial.png',
    imagenWebpUrl: null,
    alt: 'Mujer disfrutando de un tratamiento facial cosmético',
    orden: 1,
    activa: true,
    esProvisional: true,
    credito: 'Imagen provisional de uso comercial libre (ver docs/creditos_imagenes/creditos.md)',
  },
  {
    id: 'portada-2',
    imagenUrl: '/hero_chica_producto_serum.png',
    imagenWebpUrl: null,
    alt: 'Cuidado diario de la piel del rostro con sérum hidratante',
    orden: 2,
    activa: true,
    esProvisional: true,
    credito: 'Imagen provisional de uso comercial libre (ver docs/creditos_imagenes/creditos.md)',
  },
  {
    id: 'portada-3',
    imagenUrl: '/hero_chica_mascarilla_spa.png',
    imagenWebpUrl: null,
    alt: 'Momento de bienestar con mascarilla facial nutritiva',
    orden: 3,
    activa: true,
    esProvisional: true,
    credito: 'Imagen provisional de uso comercial libre (ver docs/creditos_imagenes/creditos.md)',
  },
  {
    id: 'portada-4',
    imagenUrl: '/hero_chica_producto_crema.png',
    imagenWebpUrl: null,
    alt: 'Aplicación suave de crema corporal nutritiva',
    orden: 4,
    activa: true,
    esProvisional: true,
    credito: 'Imagen provisional de uso comercial libre (ver docs/creditos_imagenes/creditos.md)',
  },
];

const VERSICULOS = [
  {
    id: 'ver-1',
    referencia: 'Salmos 139:14',
    version: 'Reina-Valera 1960 [PROVISIONAL – pendiente de verificación]',
    texto: 'Te alabaré; porque formidables, maravillosas son tus obras; estoy maravillado, y mi alma lo sabe muy bien.',
    reflexion: 'Cada persona es una creación maravillosa y tiene un valor único.',
    orden: 1,
    activo: true,
    esProvisional: true,
  },
  {
    id: 'ver-2',
    referencia: '1 Samuel 16:7',
    version: 'Reina-Valera 1960 [PROVISIONAL – pendiente de verificación]',
    texto: '…porque Jehová no mira lo que mira el hombre; pues el hombre mira lo que está delante de sus ojos, pero Jehová mira el corazón.',
    reflexion: 'La belleza interior tiene un valor que va más allá de la apariencia física.',
    orden: 2,
    activo: true,
    esProvisional: true,
  },
  {
    id: 'ver-3',
    referencia: '1 Corintios 6:19',
    version: 'Reina-Valera 1960 [PROVISIONAL – pendiente de verificación]',
    texto: '¿O ignoráis que vuestro cuerpo es templo del Espíritu Santo, el cual está en vosotros, el cual tenéis de Dios, y que no sois vuestros?',
    reflexion: 'Cuidar nuestro cuerpo también es valorar la vida que hemos recibido.',
    orden: 3,
    activo: true,
    esProvisional: true,
  },
  {
    id: 'ver-4',
    referencia: 'Proverbios 31:30',
    version: 'Reina-Valera 1960 [PROVISIONAL – pendiente de verificación]',
    texto: 'Engañosa es la gracia, y vana la hermosura; la mujer que teme a Jehová, ésa será alabada.',
    reflexion: 'La verdadera belleza también está relacionada con el carácter y los valores.',
    orden: 4,
    activo: true,
    esProvisional: true,
  },
];

const CATEGORIAS_SERVICIOS = [
  { id: 'cat-facial', codigo: 'facial', nombre: 'Tratamientos faciales', descripcion: 'Cuidado estético del rostro orientado a higiene, frescura, hidratación y luminosidad.', imagen: '/cat_facial.png', imagenWebp: '/cat_facial.webp', orden: 1, activa: true },
  { id: 'cat-luna', codigo: 'bano-de-luna', nombre: 'Baño de Luna', descripcion: 'Exfoliación, luminosidad y cuidado suave de la piel para cuerpo completo o zonas elegidas.', imagen: '/cat_luna.png', imagenWebp: '/cat_luna.webp', orden: 2, activa: true },
  { id: 'cat-corporal', codigo: 'cuidado-corporal', nombre: 'Cuidado corporal', descripcion: 'Sesiones de bienestar corporal orientadas a mejorar la apariencia y suavidad de la piel.', imagen: '/cat_corporal.png', imagenWebp: '/cat_corporal.webp', orden: 3, activa: true },
  { id: 'cat-masajes', codigo: 'masajes', nombre: 'Masajes corporales', descripcion: 'Técnicas manuales de relajación, descanso muscular y bienestar integral.', imagen: '/cat_masajes.png', imagenWebp: '/cat_masajes.webp', orden: 4, activa: true },
  { id: 'cat-depilacion', codigo: 'depilacion', nombre: 'Depilación facial y corporal', descripcion: 'Servicios de depilación cosmética organizados por zona facial o corporal [DEMO].', imagen: '/cat_depilacion.png', imagenWebp: '/cat_depilacion.webp', orden: 5, activa: true },
  { id: 'cat-pestanas', codigo: 'lifting-pestanas', nombre: 'Lifting de pestañas', descripcion: 'Realce cosmético y cuidado de pestañas realizado por personal del centro [DEMO].', imagen: '/cat_pestanas.png', imagenWebp: '/cat_pestanas.webp', orden: 6, activa: true },
  { id: 'cat-cejas', codigo: 'perfilado-cejas', nombre: 'Perfilado de cejas', descripcion: 'Diseño armónico y cuidado de cejas realizado por personal del centro [DEMO].', imagen: '/cat_cejas.png', imagenWebp: '/cat_cejas.webp', orden: 7, activa: true },
];

function mkServ(id, categoriaCodigo, categoria, nombre, descripcion, beneficios, precio, duracionMin, imgBase, extra = {}) {
  return {
    id,
    categoriaCodigo,
    categoria,
    nombre,
    descripcion,
    beneficios,
    precio,
    duracionMin,
    imagen: `${imgBase}.png`,
    imagenWebp: `${imgBase}.webp`,
    sucursales: extra.sucursales || SUCURSALES_IDS,
    overridesPorSucursal: extra.overridesPorSucursal || {},
    zonasIncluidas: extra.zonasIncluidas || null,
    zonaTipo: extra.zonaTipo || null,
    personalNota: extra.personalNota || 'Servicio estético realizado por personal del centro estético.',
    destacado: Boolean(extra.destacado),
    admitePaquetes: Boolean(extra.admitePaquetes),
    esDemo: true,
    activo: true,
  };
}

// 56 tratamientos oficiales + provisionales [DEMO] con lenguaje prudente y sin promesas médicas
const SERVICIOS = [
  // 1. Tratamientos faciales (10)
  mkServ('fac-01', 'facial', 'Tratamientos faciales', 'Limpieza facial básica', 'Higiene cosmética suave orientada a retirar impurezas superficiales del rostro.', 'Sensación de piel fresca, limpia y acondicionada.', 100, 45, '/trat_limpieza_facial'),
  mkServ('fac-02', 'facial', 'Tratamientos faciales', 'Limpieza facial profunda', 'Cuidado integral del rostro con vaporización suave y productos cosméticos purificantes.', 'Orientado a mejorar la apariencia de los poros y brindar luminosidad.', 150, 60, '/trat_limpieza_facial', { destacado: true, admitePaquetes: true, overridesPorSucursal: { upea: { precio: 140, disponible: true } } }),
  mkServ('fac-03', 'facial', 'Tratamientos faciales', 'Limpieza facial con extracción de impurezas', 'Limpieza facial minuciosa orientada a retirar comedones e impurezas superficiales.', 'Textura visualmente más limpia y uniforme.', 160, 60, '/trat_limpieza_facial'),
  mkServ('fac-04', 'facial', 'Tratamientos faciales', 'Hidratación facial intensiva', 'Aplicación de mascarillas y cosméticos hidratantes para reconfortar la piel del rostro.', 'Orientado a mejorar la suavidad, tersura y confort de la piel.', 130, 50, '/trat_hidratacion_facial', { destacado: true }),
  mkServ('fac-05', 'facial', 'Tratamientos faciales', 'Tratamiento facial iluminador', 'Cuidado estético revitalizante pensado para rostros con aspecto apagado o cansado.', 'Aporta sensación de vitalidad y brillo natural al rostro.', 140, 50, '/trat_iluminador_facial'),
  mkServ('fac-06', 'facial', 'Tratamientos faciales', 'Tratamiento antioxidante con vitamina C', 'Aplicación cosmética con activos de vitamina C para acompañar el cuidado diario del rostro.', 'Aspecto descansado y luminoso.', 150, 50, '/trat_iluminador_facial'),
  mkServ('fac-07', 'facial', 'Tratamientos faciales', 'Tratamiento para piel con acné', 'Cuidado cosmético calmante y seborregulador orientado a mejorar la apariencia de piel grasa. Ante dudas de salud, consulta a un profesional de salud.', 'Ayuda a equilibrar el brillo superficial y brinda sensación de limpieza.', 180, 60, '/trat_acne_facial'),
  mkServ('fac-08', 'facial', 'Tratamientos faciales', 'Tratamiento para mejorar la apariencia de manchas', 'Protocolo cosmético suave orientado a acompañar un tono visualmente más uniforme en el rostro.', 'Brinda luminosidad y mejora cosmética de la apariencia del tono.', 170, 60, '/trat_hidratacion_facial'),
  mkServ('fac-09', 'facial', 'Tratamientos faciales', 'Tratamiento antiedad y para líneas de expresión', 'Cuidado cosmético nutritivo con masaje facial suave orientado a pieles maduras.', 'Sensación de mayor suavidad, nutrición y aspecto descansado.', 190, 60, '/trat_antiedad_facial', { admitePaquetes: true }),
  mkServ('fac-10', 'facial', 'Tratamientos faciales', 'Exfoliación facial o peeling cosmético', 'Renovación cosmética superficial para retirar células muertas con suavidad.', 'Deja el rostro más terso y preparado para la hidratación.', 130, 45, '/trat_peeling_facial'),

  // 2. Baño de Luna (10 — incluye zonas; solapamiento documentado en docs/)
  mkServ('luna-01', 'bano-de-luna', 'Baño de Luna', 'Baño de Luna cuerpo completo', 'Ritual cosmético de exfoliación, luminosidad y cuidado suave de la piel en todo el cuerpo.', 'Piel corporal suave, luminosa e hidratada.', 220, 90, '/trat_bano_luna_cuerpo', { destacado: true, zonasIncluidas: 'Brazos, manos, espalda, cuello, escote, piernas y pies' }),
  mkServ('luna-02', 'bano-de-luna', 'Baño de Luna', 'Baño de Luna para brazos', 'Cuidado exfoliante e iluminador cosmético enfocado en los brazos.', 'Brazos suaves con aspecto luminoso.', 90, 40, '/trat_bano_luna_zonas', { zonasIncluidas: 'Brazos' }),
  mkServ('luna-03', 'bano-de-luna', 'Baño de Luna', 'Baño de Luna para piernas', 'Exfoliación e hidratación iluminadora para el cuidado cosmético de las piernas.', 'Sensación de suavidad y brillo natural en piernas.', 110, 50, '/trat_bano_luna_zonas', { zonasIncluidas: 'Piernas' }),
  mkServ('luna-04', 'bano-de-luna', 'Baño de Luna', 'Baño de Luna para espalda', 'Limpieza cosmética, exfoliación e hidratación para el cuidado de la espalda.', 'Espalda suave y acondicionada.', 100, 45, '/trat_bano_luna_zonas', { zonasIncluidas: 'Espalda' }),
  mkServ('luna-05', 'bano-de-luna', 'Baño de Luna', 'Baño de Luna para cuello y escote', 'Cuidado cosmético delicado orientado a la piel del cuello y escote.', 'Hidratación suave y aspecto luminoso.', 80, 35, '/trat_bano_luna_zonas', { zonasIncluidas: 'Cuello y escote' }),
  mkServ('luna-06', 'bano-de-luna', 'Baño de Luna', 'Baño de Luna para manos y brazos', 'Exfoliación iluminadora e hidratación cosmética desde las manos hasta los brazos.', 'Manos y brazos con tacto sedoso y luminoso.', 95, 45, '/trat_bano_luna_zonas', { zonasIncluidas: 'Manos y brazos' }),
  mkServ('luna-07', 'bano-de-luna', 'Baño de Luna', 'Baño de Luna para piernas y pies', 'Exfoliación suave de piernas complementada con hidratación reconfortante en pies.', 'Frescura y suavidad integral en piernas y pies.', 115, 55, '/trat_bano_luna_zonas', { zonasIncluidas: 'Piernas y pies' }),
  mkServ('luna-08', 'bano-de-luna', 'Baño de Luna', 'Exfoliación corporal iluminadora', 'Exfoliación cosmética suave para renovar la superficie de la piel del cuerpo.', 'Textura corporal suave y luminosa.', 130, 50, '/trat_bano_luna_cuerpo', { zonasIncluidas: 'Cuerpo completo' }),
  mkServ('luna-09', 'bano-de-luna', 'Baño de Luna', 'Hidratación corporal después de la exfoliación', 'Aplicación de emulsión corporal nutritiva para reconfortar la piel tras la exfoliación.', 'Sensación prolongada de suavidad y bienestar.', 120, 45, '/trat_bano_luna_zonas', { zonasIncluidas: 'Cuerpo completo o zona tratada' }),
  mkServ('luna-10', 'bano-de-luna', 'Baño de Luna', 'Ritual de luminosidad corporal', 'Combinación cosmética de exfoliación suave, hidratación profunda y crema satinada.', 'Bienestar integral y luminosidad corporal.', 200, 80, '/trat_bano_luna_cuerpo', { zonasIncluidas: 'Cuerpo completo' }),

  // 3. Cuidado corporal (10)
  mkServ('corp-01', 'cuidado-corporal', 'Cuidado corporal', 'Exfoliación corporal completa', 'Renovación superficial con exfoliantes cosméticos y aceites nutritivos.', 'Piel suave y lista para la hidratación.', 140, 50, '/trat_cuidado_corporal'),
  mkServ('corp-02', 'cuidado-corporal', 'Cuidado corporal', 'Hidratación corporal intensiva', 'Cuidado nutritivo con cremas emolientes para devolver confort a la piel.', 'Sensación de tersura y suavidad duradera.', 130, 50, '/trat_cuidado_corporal'),
  mkServ('corp-03', 'cuidado-corporal', 'Cuidado corporal', 'Tratamiento corporal iluminador', 'Cuidado cosmético orientado a brindar aspecto radiante en hombros, escote y piernas.', 'Brillo suave y aspecto cuidado.', 150, 60, '/trat_cuidado_corporal'),
  mkServ('corp-04', 'cuidado-corporal', 'Cuidado corporal', 'Tratamiento cosmético para la apariencia de manchas', 'Aplicación cosmética localizada orientada a mejorar la apariencia visual del tono corporal.', 'Acompaña un aspecto más homogéneo de la piel.', 160, 60, '/trat_cuidado_corporal'),
  mkServ('corp-05', 'cuidado-corporal', 'Cuidado corporal', 'Tratamiento reafirmante corporal', 'Masaje cosmético y productos tonificantes orientados a mejorar la apariencia de firmeza.', 'Sensación de piel cuidada y tonificada.', 170, 60, '/trat_cuidado_corporal', { admitePaquetes: true }),
  mkServ('corp-06', 'cuidado-corporal', 'Cuidado corporal', 'Tratamiento anticelulítico', 'Técnicas manuales cosméticas orientadas a mejorar la apariencia de la textura cutánea.', 'Acompaña una textura corporal visualmente más lisa.', 160, 60, '/trat_cuidado_corporal', { admitePaquetes: true }),
  mkServ('corp-07', 'cuidado-corporal', 'Cuidado corporal', 'Tratamiento reductor corporal', 'Sesión estética manual orientada al cuidado corporal y bienestar en zonas elegidas.', 'Sensación de ligereza y cuidado estético.', 170, 60, '/trat_cuidado_corporal', { admitePaquetes: true }),
  mkServ('corp-08', 'cuidado-corporal', 'Cuidado corporal', 'Envoltura corporal hidratante', 'Aplicación envolvente con geles y mascarillas cosméticas hidratantes.', 'Nutrición intensa y momento de calma.', 140, 50, '/trat_envoltura_corporal'),
  mkServ('corp-09', 'cuidado-corporal', 'Cuidado corporal', 'Tratamiento para mejorar la apariencia de la piel seca', 'Cuidado corporal emoliente orientado a reconfortar zonas con resequedad.', 'Suavidad inmediata y confort cutáneo.', 130, 50, '/trat_cuidado_corporal'),
  mkServ('corp-10', 'cuidado-corporal', 'Cuidado corporal', 'Tratamiento localizado para zonas específicas del cuerpo', 'Cuidado cosmético focalizado según la zona preferida del cliente.', 'Atención personalizada para la zona seleccionada.', 120, 45, '/trat_cuidado_corporal'),

  // 4. Masajes corporales (10)
  mkServ('mas-01', 'masajes', 'Masajes corporales', 'Masaje relajante', 'Maniobras suaves y rítmicas orientadas al descanso y bienestar general.', 'Alivio de la sensación de cansancio y calma.', 160, 60, '/trat_masaje_relajante', { destacado: true, admitePaquetes: true }),
  mkServ('mas-02', 'masajes', 'Masajes corporales', 'Masaje descontracturante', 'Presión manual moderada en espalda y hombros para favorecer el descanso muscular.', 'Sensación de alivio y soltura corporal.', 180, 60, '/trat_masaje_descontracturante'),
  mkServ('mas-03', 'masajes', 'Masajes corporales', 'Masaje de espalda y cuello', 'Sesión enfocada en zona dorsal y cervical para desconectar de la rutina diaria.', 'Descanso rápido en cuello y espalda.', 110, 40, '/trat_masaje_relajante'),
  mkServ('mas-04', 'masajes', 'Masajes corporales', 'Masaje de piernas y pies', 'Movimientos suaves orientados al confort de piernas cansadas y pies.', 'Sensación de frescura y ligereza.', 100, 45, '/trat_masaje_relajante'),
  mkServ('mas-05', 'masajes', 'Masajes corporales', 'Masaje corporal completo', 'Recorrido relajante de pies a cabeza con aceites cosméticos tibios.', 'Bienestar integral y descanso profundo.', 200, 75, '/trat_masaje_relajante'),
  mkServ('mas-06', 'masajes', 'Masajes corporales', 'Masaje reductor', 'Maniobras manuales estéticas focalizadas en zonas corporales seleccionadas.', 'Sensación tonificante y bienestar.', 150, 50, '/trat_masaje_descontracturante'),
  mkServ('mas-07', 'masajes', 'Masajes corporales', 'Masaje anticelulítico', 'Técnica manual cosmética orientada a mejorar la apariencia externa de la piel.', 'Acompaña el cuidado estético corporal.', 150, 50, '/trat_masaje_descontracturante'),
  mkServ('mas-08', 'masajes', 'Masajes corporales', 'Masaje con piedras calientes', 'Sesión relajante con piedras volcánicas templadas que brindan calor suave.', 'Relajación profunda y sensación reconfortante.', 210, 75, '/trat_masaje_piedras', { destacado: true }),
  mkServ('mas-09', 'masajes', 'Masajes corporales', 'Maderoterapia corporal', 'Masaje estético realizado con instrumentos anatómicos de madera.', 'Bienestar corporal y cuidado estético.', 170, 60, '/trat_masaje_descontracturante'),
  mkServ('mas-10', 'masajes', 'Masajes corporales', 'Masaje con aromaterapia', 'Masaje relajante acompañado de aromas suaves de aceites esenciales cosméticos.', 'Ambiente de calma y descanso sensorial.', 170, 60, '/trat_masaje_relajante'),

  // 5. Depilación facial y corporal (10 provisionales [DEMO], por zona facial o corporal)
  mkServ('dep-01', 'depilacion', 'Depilación facial y corporal', 'Depilación facial (bozo) [DEMO]', 'Depilación cosmética suave con cera tibia en zona del bozo.', 'Zona limpia y cuidada con productos calmantes.', 40, 20, '/trat_depilacion', { zonaTipo: 'facial' }),
  mkServ('dep-02', 'depilacion', 'Depilación facial y corporal', 'Depilación de mentón [DEMO]', 'Retiro cosmético suave del vello en mentón con acabado calmante.', 'Piel suave y despejada.', 40, 20, '/trat_depilacion', { zonaTipo: 'facial' }),
  mkServ('dep-03', 'depilacion', 'Depilación facial y corporal', 'Depilación facial completa [DEMO]', 'Depilación cosmética integral de rostro (bozo, mentón y patillas).', 'Rostro limpio y suave.', 90, 40, '/trat_depilacion', { zonaTipo: 'facial' }),
  mkServ('dep-04', 'depilacion', 'Depilación facial y corporal', 'Depilación de axilas [DEMO]', 'Depilación cosmética de axilas con aplicación posterior de gel refrescante.', 'Axilas limpias y suaves.', 50, 25, '/trat_depilacion', { zonaTipo: 'corporal' }),
  mkServ('dep-05', 'depilacion', 'Depilación facial y corporal', 'Depilación de brazos [DEMO]', 'Depilación suave con cera cosmética para ambos brazos.', 'Brazos tersos y cuidados.', 70, 35, '/trat_depilacion', { zonaTipo: 'corporal' }),
  mkServ('dep-06', 'depilacion', 'Depilación facial y corporal', 'Depilación de piernas completas [DEMO]', 'Depilación cosmética integral de piernas con loción hidratante posterior.', 'Suavidad prolongada en piernas.', 130, 50, '/trat_depilacion', { zonaTipo: 'corporal' }),
  mkServ('dep-07', 'depilacion', 'Depilación facial y corporal', 'Depilación de medias piernas [DEMO]', 'Depilación cosmética desde rodilla hasta tobillo con acabado suave.', 'Piernas limpias y suaves.', 80, 35, '/trat_depilacion', { zonaTipo: 'corporal' }),
  mkServ('dep-08', 'depilacion', 'Depilación facial y corporal', 'Depilación de zona íntima [DEMO]', 'Depilación cosmética delicada realizada con higiene y privacidad por personal del centro.', 'Cuidado respetuoso y acabado suave.', 110, 40, '/trat_depilacion', { zonaTipo: 'corporal' }),
  mkServ('dep-09', 'depilacion', 'Depilación facial y corporal', 'Depilación de espalda [DEMO]', 'Depilación cosmética completa de espalda con gel refrescante.', 'Espalda limpia y uniforme.', 100, 40, '/trat_depilacion', { zonaTipo: 'corporal' }),
  mkServ('dep-10', 'depilacion', 'Depilación facial y corporal', 'Depilación de cuerpo completo [DEMO]', 'Sesión completa de depilación cosmética en zonas corporales seleccionadas.', 'Cuidado integral y suavidad general.', 240, 90, '/trat_depilacion', { zonaTipo: 'corporal' }),

  // 6. Lifting de pestañas (3 provisionales [DEMO])
  mkServ('lift-01', 'lifting-pestanas', 'Lifting de pestañas', 'Lifting de pestañas [DEMO]', 'Curvatura cosmética natural de pestañas desde la raíz.', 'Realza la mirada de forma natural.', 90, 45, '/cat_pestanas', { personalNota: 'Servicio de belleza realizado por personal del centro.' }),
  mkServ('lift-02', 'lifting-pestanas', 'Lifting de pestañas', 'Lifting con tinte [DEMO]', 'Curvatura cosmética de pestañas complementada con tinte oscuro.', 'Mayor definición y orden en la mirada.', 120, 55, '/cat_pestanas', { destacado: true, personalNota: 'Servicio de belleza realizado por personal del centro.' }),
  mkServ('lift-03', 'lifting-pestanas', 'Lifting de pestañas', 'Retoque o mantenimiento de lifting [DEMO]', 'Cuidado nutritivo de mantenimiento para pestañas.', 'Acompaña el cuidado y suavidad de las pestañas.', 70, 35, '/cat_pestanas', { personalNota: 'Servicio de belleza realizado por personal del centro.' }),

  // 7. Perfilado de cejas (3 provisionales [DEMO])
  mkServ('cej-01', 'perfilado-cejas', 'Perfilado de cejas', 'Perfilado de cejas [DEMO]', 'Diseño armónico y perfilado de cejas respetando la forma del rostro.', 'Cejas ordenadas y definidas.', 60, 30, '/cat_cejas', { personalNota: 'Servicio de belleza realizado por personal del centro.' }),
  mkServ('cej-02', 'perfilado-cejas', 'Perfilado de cejas', 'Perfilado con tinte [DEMO]', 'Perfilado de cejas complementado con sombreado temporal cosmético.', 'Aspecto definido y equilibrado.', 90, 45, '/cat_cejas', { personalNota: 'Servicio de belleza realizado por personal del centro.' }),
  mkServ('cej-03', 'perfilado-cejas', 'Perfilado de cejas', 'Diseño y depilación de cejas [DEMO]', 'Limpieza y definición cuidadosa del contorno de cejas.', 'Arco limpio y natural.', 50, 25, '/cat_cejas', { personalNota: 'Servicio de belleza realizado por personal del centro.' }),
];

const PAQUETES_SERVICIOS = [
  { id: 'paq-facial-4', servicioId: 'fac-02', nombre: 'Paquete 4 sesiones — Limpieza facial profunda [DEMO]', numeroSesiones: 4, precioPaquete: 520.0, activo: true },
  { id: 'paq-masaje-4', servicioId: 'mas-01', nombre: 'Paquete 4 sesiones — Masaje relajante [DEMO]', numeroSesiones: 4, precioPaquete: 560.0, activo: true },
  { id: 'paq-corp-6', servicioId: 'corp-05', nombre: 'Paquete 6 sesiones — Cuidado reafirmante corporal [DEMO]', numeroSesiones: 6, precioPaquete: 880.0, activo: true },
];

// Promociones GLOBALES — SIN sucursales, porcentaje calculado por calcularPorcentajeDescuento
function mkPromo(id, titulo, descripcion, precioHabitual, precioPromocional, vigencia, condiciones, servicioId, etiqueta, imgBase, destacada) {
  const calc = calcularPorcentajeDescuento(precioHabitual, precioPromocional);
  return {
    id,
    titulo,
    descripcion,
    precioHabitual: calc.precioHabitual,
    precioPromocional: calc.precioPromocional,
    porcentajeDescuento: calc.porcentajeDescuento,
    ahorroBs: calc.ahorroBs,
    vigencia,
    condiciones,
    servicioId,
    etiqueta,
    imagen: `${imgBase}.png`,
    imagenWebp: `${imgBase}.webp`,
    destacada: Boolean(destacada),
    activa: true,
  };
}

const PROMOCIONES = [
  mkPromo(
    'promo-bano-luna-facial',
    'Renovación Total: Baño de Luna + Facial',
    'Disfruta un Baño de Luna cuerpo completo acompañado de limpieza facial iluminadora a precio especial.',
    370,
    296,
    'Vigente hasta el 31/12/2026',
    'Válido para reservas realizadas durante el periodo vigente. No acumulable con otras ofertas.',
    'luna-01',
    'Promoción vigente',
    '/promo_bano_luna_facial',
    true
  ),
  mkPromo(
    'promo-piedras-relajante',
    'Bienestar Integral: Masaje con Piedras Calientes',
    'Momento de descanso profundo con piedras volcánicas templadas y aromaterapia a tarifa preferencial.',
    210,
    168,
    'Vigente hasta el 31/12/2026',
    'Sujeto a disponibilidad de horario. Reserva previa recomendada.',
    'mas-08',
    'Oferta especial',
    '/promo_masaje_piedras',
    false
  ),
  mkPromo(
    'promo-mirada-radiante',
    'Pack Mirada Radiante: Lifting + Perfilado',
    'Combina lifting de pestañas con tinte y perfilado de cejas en una sola visita de belleza.',
    180,
    135,
    'Vigente hasta el 31/12/2026',
    'Servicio de belleza realizado por personal del centro. Válido con reserva previa.',
    'lift-02',
    'Oferta especial',
    '/promo_mirada_radiante',
    false
  ),
];

const MARCAS = [
  { id: 'marca-tk-demo', nombre: 'Línea Botánica Demo', activa: true },
  { id: 'marca-bioluz-demo', nombre: 'Bio-Luz Cuidado Demo', activa: true },
];

const CATEGORIAS_PRODUCTOS = [
  { id: 'cp-facial', nombre: 'Cuidado Facial', tipo: 'facial', activa: true },
  { id: 'cp-corporal', nombre: 'Cuidado Corporal', tipo: 'corporal', activa: true },
];

const PRODUCTOS = [
  { id: 'prod-serum-hialuronico', nombre: 'Sérum Facial Hidratante [DEMO]', marca: 'Línea Botánica Demo', categoria: 'Cuidado Facial', tipo: 'facial', descripcion: 'Concentrado ligero para acompañar la hidratación diaria del rostro.', funcion: 'Hidratación cosmética superficial del rostro.', instruccionesUso: 'Aplicar 3 a 4 gotas sobre el rostro limpio mañana y noche.', serviciosRelacionados: ['Hidratación facial intensiva', 'Limpieza facial profunda'], precio: 140.0, stockMinimo: 4, imagen: '/prod_serum_facial.png', imagenWebp: '/prod_serum_facial.webp', esProvisional: true, publicado: true, activo: true },
  { id: 'prod-protector-solar', nombre: 'Protector Solar Facial FPS 50+ [DEMO]', marca: 'Línea Botánica Demo', categoria: 'Cuidado Facial', tipo: 'facial', descripcion: 'Fluido cosmético de toque seco para acompañar la rutina diurna.', funcion: 'Fotoprotección cosmética diaria.', instruccionesUso: 'Aplicar antes de la exposición solar y reaplicar según necesidad.', serviciosRelacionados: ['Exfoliación facial o peeling cosmético', 'Tratamiento para mejorar la apariencia de manchas'], precio: 150.0, stockMinimo: 5, imagen: '/prod_protector_solar.png', imagenWebp: '/prod_protector_solar.webp', esProvisional: true, publicado: true, activo: true },
  { id: 'prod-gel-exfoliante', nombre: 'Gel Exfoliante Facial Suave [DEMO]', marca: 'Línea Botánica Demo', categoria: 'Cuidado Facial', tipo: 'facial', descripcion: 'Gel cosmético con partículas finas para higiene semanal del rostro.', funcion: 'Exfoliación cosmética suave.', instruccionesUso: 'Masajear suavemente sobre rostro húmedo 1 vez por semana y enjuagar.', serviciosRelacionados: ['Limpieza facial básica', 'Exfoliación facial o peeling cosmético'], precio: 95.0, stockMinimo: 3, imagen: '/prod_gel_exfoliante.png', imagenWebp: '/prod_gel_exfoliante.webp', esProvisional: true, publicado: true, activo: true },
  { id: 'prod-tonico-rosas', nombre: 'Loción Tónica de Rosas [DEMO]', marca: 'Bio-Luz Cuidado Demo', categoria: 'Cuidado Facial', tipo: 'facial', descripcion: 'Loción refrescante para complementar la limpieza facial diaria.', funcion: 'Refrescar y acondicionar el rostro.', instruccionesUso: 'Rociar a 20 cm sobre la piel limpia.', serviciosRelacionados: ['Limpieza facial básica', 'Tratamiento facial iluminador'], precio: 80.0, stockMinimo: 3, imagen: '/prod_tonico_rosas.png', imagenWebp: '/prod_tonico_rosas.webp', esProvisional: true, publicado: true, activo: true },
  { id: 'prod-mascarilla-arcilla', nombre: 'Mascarilla Facial de Arcilla [DEMO]', marca: 'Línea Botánica Demo', categoria: 'Cuidado Facial', tipo: 'facial', descripcion: 'Mascarilla cosmética para piel con brillo en zona T.', funcion: 'Limpieza cosmética y control visual de brillo.', instruccionesUso: 'No disponible', serviciosRelacionados: ['Tratamiento para piel con acné', 'Limpieza facial profunda'], precio: 105.0, stockMinimo: 3, imagen: '/prod_mascarilla_arcilla.png', imagenWebp: '/prod_mascarilla_arcilla.webp', esProvisional: true, publicado: true, activo: true },
  { id: 'prod-crema-corporal', nombre: 'Crema Nutritiva Corporal [DEMO]', marca: 'Bio-Luz Cuidado Demo', categoria: 'Cuidado Corporal', tipo: 'corporal', descripcion: 'Emulsión cremosa para el cuidado diario de zonas resecas del cuerpo.', funcion: 'Hidratación y suavidad corporal.', instruccionesUso: 'Aplicar tras el baño con masajes suaves.', serviciosRelacionados: ['Hidratación corporal intensiva', 'Baño de Luna cuerpo completo'], precio: 110.0, stockMinimo: 3, imagen: '/prod_crema_corporal.png', imagenWebp: '/prod_crema_corporal.webp', esProvisional: true, publicado: true, activo: true },
  { id: 'prod-aceite-almendras', nombre: 'Aceite Corporal de Almendras [DEMO]', marca: 'Bio-Luz Cuidado Demo', categoria: 'Cuidado Corporal', tipo: 'corporal', descripcion: 'Aceite ligero de aroma suave para masajes y cuidado corporal.', funcion: 'Suavizar y acondicionar la piel del cuerpo.', instruccionesUso: 'Masajear sobre la piel ligeramente húmeda.', serviciosRelacionados: ['Masaje relajante', 'Masaje con aromaterapia'], precio: 85.0, stockMinimo: 4, imagen: '/prod_aceite_almendras.png', imagenWebp: '/prod_aceite_almendras.webp', esProvisional: true, publicado: true, activo: true },
  { id: 'prod-sales-lavanda', nombre: 'Sales Exfoliantes de Lavanda [DEMO]', marca: 'Bio-Luz Cuidado Demo', categoria: 'Cuidado Corporal', tipo: 'corporal', descripcion: 'Sales cosméticas aromáticas para el mantenimiento posterior al Baño de Luna.', funcion: 'Exfoliación corporal suave.', instruccionesUso: 'Usar bajo la ducha 1 vez por semana frotando suavemente.', serviciosRelacionados: ['Baño de Luna cuerpo completo', 'Exfoliación corporal completa'], precio: 75.0, stockMinimo: 3, imagen: '/prod_sales_lavanda.png', imagenWebp: '/prod_sales_lavanda.webp', esProvisional: true, publicado: true, activo: true },
];

const FAQS = [
  { id: 'faq-horarios', pregunta: '¿Cuál es el horario de atención?', respuesta: 'Atendemos de lunes a sábado de 08:30 a 19:30 en nuestras 4 sucursales (Villa Fátima, UPEA, Ceja y Max Paredes). Los domingos permanecemos cerrados.', palabrasClave: ['horario', 'abierto', 'domingo', 'hora', 'atencion'] },
  { id: 'faq-cancelacion', pregunta: '¿Con cuánta anticipación puedo cancelar o reprogramar mi cita?', respuesta: 'Puedes cancelar o reprogramar tu cita desde "Mis citas" con al menos 2 horas de anticipación. Si falta menos tiempo, comunícate por WhatsApp con tu sucursal.', palabrasClave: ['cancelar', 'reprogramar', 'cambiar', 'anticipacion', 'horas'] },
  { id: 'faq-pagos', pregunta: '¿Qué métodos de pago aceptan?', respuesta: 'Aceptamos efectivo, QR Simple, transferencia bancaria y tarjeta de forma presencial en sucursal. También ofrecemos planes en cuotas exactas en Bolivianos (Bs).', palabrasClave: ['pago', 'qr', 'tarjeta', 'efectivo', 'cuotas', 'transferencia'] },
  { id: 'faq-reservas', pregunta: '¿Cómo agendo una cita?', respuesta: 'Inicia sesión o regístrate, entra a "Agendar cita", elige tu sucursal, el servicio, una fecha disponible en el calendario y tu horario libre.', palabrasClave: ['reservar', 'agendar', 'cita', 'turno', 'como'] },
  { id: 'faq-capacidad', pregunta: '¿Pueden atender a dos personas al mismo tiempo?', respuesta: 'Sí, cada una de nuestras 4 sucursales cuenta con 2 integrantes de personal del centro estético disponibles simultáneamente.', palabrasClave: ['dos', 'acompanante', 'simultaneo', 'capacidad', 'amiga'] },
  { id: 'faq-productos', pregunta: '¿Cómo puedo adquirir un producto del catálogo?', respuesta: 'Desde la página "Productos" puedes iniciar sesión y enviar una solicitud de producto sin pago web. El personal de la sucursal coordinará contigo la entrega y pago presencial.', palabrasClave: ['producto', 'comprar', 'solicitar', 'crema', 'serum'] },
];

async function upsertUsuario(u) {
  let record;
  try {
    record = await auth.getUserByEmail(u.email);
    await auth.updateUser(record.uid, {
      password: u.password,
      displayName: u.nombre,
      disabled: false,
    });
  } catch (_err) {
    record = await auth.createUser({
      uid: u.uid,
      email: u.email,
      password: u.password,
      displayName: u.nombre,
      disabled: false,
    });
  }

  await auth.setCustomUserClaims(record.uid, { role: u.role, sucursales: u.sucursales });

  await db.collection('users').doc(record.uid).set(
    {
      nombre: u.nombre,
      telefono: u.telefono,
      email: u.email,
      role: u.role,
      sucursales: u.sucursales,
      sucursalPreferida: u.role === 'cliente' ? 'villa-fatima' : null,
      aceptaWhatsapp: true,
      aceptaTerminos: true,
      fechaNacimiento: null,
      activo: true,
      creadoEn: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  // Preferencias por defecto para staff
  if (u.role === 'admin' || u.role === 'encargado') {
    await db.collection('preferencias_usuario').doc(record.uid).set(
      { alertaSonoraReservas: true, actualizadoEn: FieldValue.serverTimestamp() },
      { merge: true }
    );
  }

  return record.uid;
}

async function seed() {
  console.log(`Sembrando datos completos en proyecto "${PROJECT_ID}"...`);

  for (const s of SUCURSALES) {
    const { id, ...data } = s;
    await db.collection('sucursales').doc(id).set(data, { merge: true });
  }
  for (const u of USUARIOS) {
    await upsertUsuario(u);
  }
  for (const img of PORTADA_IMAGENES) {
    const { id, ...data } = img;
    await db.collection('portada_imagenes').doc(id).set(data, { merge: true });
  }
  for (const v of VERSICULOS) {
    const { id, ...data } = v;
    await db.collection('versiculos').doc(id).set(data, { merge: true });
  }
  for (const c of CATEGORIAS_SERVICIOS) {
    const { id, ...data } = c;
    await db.collection('categorias_servicios').doc(id).set(data, { merge: true });
  }
  for (const s of SERVICIOS) {
    const { id, ...data } = s;
    await db.collection('servicios').doc(id).set(data, { merge: true });
  }
  await db.collection('configuracion').doc('general').set(
    { paquetesHabilitados: true, actualizadoEn: FieldValue.serverTimestamp() },
    { merge: true }
  );
  for (const p of PAQUETES_SERVICIOS) {
    const { id, ...data } = p;
    await db.collection('paquetes_servicios').doc(id).set(data, { merge: true });
  }
  for (const pr of PROMOCIONES) {
    const { id, ...data } = pr;
    await db.collection('promociones').doc(id).set(data, { merge: true });
  }
  for (const m of MARCAS) {
    const { id, ...data } = m;
    await db.collection('marcas').doc(id).set(data, { merge: true });
  }
  for (const cp of CATEGORIAS_PRODUCTOS) {
    const { id, ...data } = cp;
    await db.collection('categorias_productos').doc(id).set(data, { merge: true });
  }

  // Productos + Inventario de VENTA exclusivamente + disponibilidad_productos + movimientos iniciales
  const stockInicialPorSucursal = {
    'villa-fatima': [12, 10, 8, 9, 7, 6, 14, 10],
    upea: [10, 4, 7, 8, 0, 5, 10, 8], // mascarilla arcilla agotada en UPEA (0) para probar filtro/disponibilidad
    ceja: [11, 9, 2, 7, 6, 8, 12, 9],
    'max-paredes': [9, 8, 6, 6, 5, 2, 11, 7],
  };

  for (let i = 0; i < PRODUCTOS.length; i++) {
    const prod = PRODUCTOS[i];
    const { id, ...data } = prod;
    await db.collection('productos').doc(id).set(data, { merge: true });

    const sucursalesDisponibles = {};
    for (const suc of SUCURSALES) {
      const stockInicial = stockInicialPorSucursal[suc.id][i];
      sucursalesDisponibles[suc.id] = stockInicial > 0;

      const invId = `${suc.id}_${id}`;
      const movId = `seed_init_${invId}`;
      const existingMov = await db.collection('movimientos').doc(movId).get();

      if (!existingMov.exists) {
        await db.collection('inventario').doc(invId).set({
          sucursalId: suc.id,
          sucursalNombre: suc.nombre,
          productoId: id,
          productoNombre: prod.nombre,
          stock: stockInicial,
          stockMinimo: prod.stockMinimo,
          actualizadoEn: FieldValue.serverTimestamp(),
        });
        if (stockInicial > 0) {
          await db.collection('movimientos').doc(movId).set({
            tipo: 'entrada',
            direccion: 'entrada',
            cantidad: stockInicial,
            delta: stockInicial,
            stockAntes: 0,
            stockDespues: stockInicial,
            sucursalId: suc.id,
            sucursalNombre: suc.nombre,
            productoId: id,
            productoNombre: prod.nombre,
            motivo: 'Stock inicial de venta (seed)',
            usuario: 'Directora General HTK',
            usuarioId: 'admin-htk',
            fecha: FieldValue.serverTimestamp(),
          });
        }
      }
    }

    await db.collection('disponibilidad_productos').doc(id).set({
      productoId: id,
      sucursalesDisponibles,
      disponibleGeneral: Object.values(sucursalesDisponibles).some(Boolean),
      actualizadoEn: FieldValue.serverTimestamp(),
    });
  }

  for (const f of FAQS) {
    const { id, ...data } = f;
    await db.collection('faq').doc(id).set(data, { merge: true });
  }

  // Cita demo + ocupación sin PII + aviso inicial
  const hoy = ahoraBolivia().fecha;
  let fechaDemo = sumarDias(hoy, 1);
  if (new Date(`${fechaDemo}T12:00:00Z`).getUTCDay() === 0) fechaDemo = sumarDias(hoy, 2);

  const citaDemoRef = db.collection('citas').doc('cita-demo-1');
  if (!(await citaDemoRef.get()).exists) {
    await citaDemoRef.set({
      clienteId: 'cliente-demo',
      clienteNombre: 'María González',
      clienteTelefono: '+591 71122334',
      sucursalId: 'villa-fatima',
      sucursalNombre: 'Villa Fátima',
      servicioId: 'fac-02',
      servicioNombre: 'Limpieza facial profunda',
      precio: 150.0,
      fecha: fechaDemo,
      hora: '10:00',
      horaFin: '11:00',
      duracionMin: 60,
      estado: 'confirmada',
      canal: 'web',
      notas: 'Cita de demostración inicial',
      recordatorioEnviado: false,
      creadoPor: 'cliente-demo',
      creadoEn: FieldValue.serverTimestamp(),
      actualizadoEn: FieldValue.serverTimestamp(),
    });

    await db.collection('ocupacion').doc(`villa-fatima_${fechaDemo}`).set({
      sucursalId: 'villa-fatima',
      fecha: fechaDemo,
      capacidad: 2,
      totalActivas: 1,
      bloques: [{ hora: '10:00', horaFin: '11:00', duracionMin: 60, estado: 'confirmada' }],
      actualizadoEn: FieldValue.serverTimestamp(),
    });
  }

  const tratDemoRef = db.collection('tratamientos').doc('tratamiento-demo-1');
  if (!(await tratDemoRef.get()).exists) {
    const cuotas = repartirCuotas(300.0, 3, hoy);
    cuotas[0].pagado = cuotas[0].monto;
    cuotas[0].saldo = 0;
    cuotas[0].estado = 'pagada';

    await tratDemoRef.set({
      clienteId: 'cliente-demo',
      clienteNombre: 'María González',
      sucursalId: 'villa-fatima',
      sucursalNombre: 'Villa Fátima',
      servicioId: 'luna-01',
      servicioNombre: 'Baño de Luna cuerpo completo (Plan 3 cuotas)',
      fecha: hoy,
      notas: 'Plan demostrativo con primera cuota abonada por QR.',
      total: 300.0,
      saldo: 200.0,
      estado: 'activo',
      cuotas,
      creadoPor: 'encargado-villa-fatima',
      creadoPorNombre: 'Encargada Villa Fátima',
      creadoEn: FieldValue.serverTimestamp(),
      actualizadoEn: FieldValue.serverTimestamp(),
    });

    await db.collection('pagos').doc('pago-demo-1').set({
      tratamientoId: 'tratamiento-demo-1',
      clienteId: 'cliente-demo',
      clienteNombre: 'María González',
      sucursalId: 'villa-fatima',
      sucursalNombre: 'Villa Fátima',
      servicioNombre: 'Baño de Luna cuerpo completo (Plan 3 cuotas)',
      monto: 100.0,
      metodo: 'qr',
      numeroCuota: 1,
      cuotasAfectadas: [1],
      saldoDespues: 200.0,
      notas: 'Primera cuota abonada',
      usuarioId: 'encargado-villa-fatima',
      usuarioNombre: 'Encargada Villa Fátima',
      fechaStr: hoy,
      fecha: FieldValue.serverTimestamp(),
    });
  }

  console.log(`✔ Seed completo: ${SUCURSALES.length} sucursales, ${CATEGORIAS_SERVICIOS.length} categorías, ${SERVICIOS.length} tratamientos, ${PRODUCTOS.length} productos, ${PROMOCIONES.length} promociones globales, ${VERSICULOS.length} versículos y ${PORTADA_IMAGENES.length} fotos de portada.`);
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Error al ejecutar seed:', err);
    process.exit(1);
  });
