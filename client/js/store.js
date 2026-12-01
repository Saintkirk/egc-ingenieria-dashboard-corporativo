// Estado espejo de la demo. La fuente principal es la API persistente cuando está disponible;
// localStorage solo permite abrir las páginas estáticas de GitHub Pages sin servidor.
// Reglas de transición alineadas con la matriz de permisos del informe (sección 5.2) y con
// EstadoService (PU-01): cada acción sale de un estado exacto, la ejecuta un rol permitido y,
// para terreno y dibujante, solo sobre sitios propios. Los datos viven en localStorage del navegador.

const CLAVE = 'egc-demo-v2';

export const ESTADOS = [
  'Recibido', 'Visita programada', 'Visitado', 'Evidencias completas', 'En dibujo',
  'Plano listo', 'En revisión', 'En corrección', 'Aprobado interno', 'Entregado',
  'Con observaciones del cliente', 'Aprobado por el cliente', 'Facturado', 'Anulado', 'Visita fallida'
];

// Identidad de los usuarios de demostración que tienen alcance "propios"
export const ACTORES = { terreno: 'Equipo A', dibujante: 'Dibujante 2' };

export const REQUISITOS = [
  { id: 'fotografias', etiqueta: 'Fotografías de terreno' },
  { id: 'croquis', etiqueta: 'Croquis de terreno' },
  { id: 'informe', etiqueta: 'Informe de visita (Excel)' },
  { id: 'dibujante', etiqueta: 'Dibujante asignado' },
  { id: 'plano', etiqueta: 'Plano PN (DWG y PDF)' },
  { id: 'fotomontaje', etiqueta: 'Fotomontaje (FM)' },
  { id: 'revision', etiqueta: 'Dictamen interno aprobado' }
];

// desde / hacia son índices de ESTADOS
export const ACCIONES = [
  { id: 'programar', etiqueta: 'Programar visita', desde: 0, hacia: 1, roles: ['jefe'] },
  { id: 'visita', etiqueta: 'Registrar visita', desde: 1, hacia: 2, roles: ['jefe', 'terreno'] },
  { id: 'informe', etiqueta: 'Completar evidencias', desde: 2, hacia: 3, roles: ['jefe', 'terreno'] },
  { id: 'dibujante', etiqueta: 'Asignar dibujante', desde: 3, hacia: 4, roles: ['jefe'] },
  { id: 'plano', etiqueta: 'Enlazar PN', desde: 4, hacia: 5, roles: ['jefe', 'dibujante'] },
  { id: 'enviar_revision', etiqueta: 'Enviar a revisión', desde: 5, hacia: 6, roles: ['jefe'] },
  { id: 'enviar_revision_directa', etiqueta: 'Enviar a revisión', desde: 3, hacia: 6, roles: ['jefe'] },
  { id: 'observar', etiqueta: 'Registrar corrección', desde: 6, hacia: 7, roles: ['revisor'] },
  { id: 'corregir', etiqueta: 'Cerrar corrección', desde: 7, hacia: 6, roles: ['jefe', 'terreno', 'dibujante'] },
  { id: 'aprobar', etiqueta: 'Aprobar internamente', desde: 6, hacia: 8, roles: ['revisor'] },
  { id: 'entregar', etiqueta: 'Registrar entrega', desde: 8, hacia: 9, roles: ['revisor', 'jefe'] },
  { id: 'observacion_cliente', etiqueta: 'Registrar observación del cliente', desde: 9, hacia: 10, roles: ['revisor'] },
  { id: 'aprobar_cliente', etiqueta: 'Registrar aprobación del cliente', desde: 9, hacia: 11, roles: ['revisor'] },
  { id: 'facturar', etiqueta: 'Facturar', desde: 11, hacia: 12, roles: ['jefe'] },
  { id: 'anular', etiqueta: 'Anular sitio', desde: 0, hacia: 13, roles: ['jefe'] },
  { id: 'anular_programado', etiqueta: 'Anular sitio', desde: 1, hacia: 13, roles: ['jefe'] },
  { id: 'visita_fallida', etiqueta: 'Registrar visita fallida', desde: 1, hacia: 14, roles: ['jefe', 'terreno'] },
  { id: 'facturar_fallida', etiqueta: 'Facturar visita fallida', desde: 14, hacia: 12, roles: ['jefe'] }
];

// Contadores del panel para sitios que no se listan en la tabla de la maqueta
const KPI_BASE = [3, 2, 1, 2, 4, 1, 2, 1, 2, 5, 1, 2, 6, 0, 0];

// Sitios históricos que no aparecen en la tabla pero sí cuentan para el aviso de duplicado
const SITIOS_FUERA_DE_VISTA = {
  '0399': { nombre: 'Los Pinos', estado: 5 },
  '0365': { nombre: 'El Mirador', estado: 6 }
};

const FECHAS_SEMILLA = ['10-11', '12-11', '19-11', '20-11', '22-11', '23-11', '24-11', '24-11'];

const textoHistorial = (estado, s) => [
  'Jefe registró la asignación',
  'Jefe programó la visita',
  `${s.equipo} registró la visita`,
  `${s.equipo} completó las evidencias`,
  `Jefe asignó a ${s.dibujante ?? ACTORES.dibujante}`,
  `${s.dibujante ?? ACTORES.dibujante} enlazó PN`,
  'Jefe envió el expediente a revisión',
  'Revisor registró correcciones',
  'Revisor aprobó internamente',
  'Revisor registró la entrega',
  'Cliente devolvió observaciones',
  'Cliente aprobó el expediente',
  'Jefe registró la facturación',
  'Jefe anuló el sitio',
  `${s.equipo} registró visita fallida`
][estado];

export const requisitosSitio = sitio => {
  const evidencias = sitio.evidencias ?? {};
  const requierePlano = ['TSS Nuevo', 'Survey'].includes(sitio.tipo);
  const requiereFotomontaje = sitio.cliente === 'WOM' && sitio.tipo === 'TSS Nuevo';
  return {
    fotografias: evidencias.fotografias ?? sitio.estado >= 3,
    croquis: evidencias.croquis ?? sitio.estado >= 3,
    informe: evidencias.informe ?? sitio.estado >= 3,
    dibujante: requierePlano ? Boolean(sitio.dibujante) : true,
    plano: requierePlano ? (evidencias.plano ?? sitio.estado >= 5) : true,
    fotomontaje: requiereFotomontaje ? Boolean(evidencias.fotomontaje) : true,
    revision: sitio.revision?.resultado === 'aprobado'
  };
};

export const requisitosFaltantes = (sitio, ids = Object.keys(requisitosSitio(sitio))) => {
  const completos = requisitosSitio(sitio);
  return REQUISITOS.filter(r => ids.includes(r.id) && !completos[r.id]).map(r => r.etiqueta);
};

const requisitosPorAccion = {
  informe: ['fotografias', 'croquis', 'informe'],
  dibujante: ['fotografias', 'croquis', 'informe'],
  plano: ['dibujante'],
  enviar_revision: ['fotografias', 'croquis', 'informe', 'dibujante', 'plano'],
  enviar_revision_directa: ['fotografias', 'croquis', 'informe'],
  entregar: ['fotografias', 'croquis', 'informe', 'dibujante', 'plano', 'revision', 'fotomontaje'],
  facturar: ['revision']
};

const conHistorial = s => {
  s.historial = Array.from({ length: s.estado + 1 }, (_, i) => ({
    fecha: FECHAS_SEMILLA[i], texto: textoHistorial(i, s), estado: i
  }));
  return s;
};

const crearSemilla = () => {
  const sitios = [
    { id: '0412', nombre: 'Cerro Alegre', cliente: 'WOM', tipo: 'TSS Nuevo', comuna: 'Valparaíso · Valparaíso',
      plazo: '28-11-2026', estado: 1, equipo: 'Equipo A', responsable: 'Equipo A', dibujante: null, revision: null, atraso: false },
    { id: '0388', nombre: 'Lomas Norte', cliente: 'WOM', tipo: 'TSS Nuevo', comuna: 'Quilicura · Metropolitana',
      plazo: '25-11-2026', estado: 6, equipo: 'Equipo A', responsable: 'Revisor', dibujante: 'Dibujante 2', revision: null,
      evidencias: { fotografias: true, croquis: true, informe: true, plano: true, fotomontaje: true }, atraso: true },
    { id: '0431', nombre: 'Valle Sur', cliente: 'Entel', tipo: 'Survey', comuna: 'Maipú · Metropolitana',
      plazo: '30-11-2026', estado: 4, equipo: 'Equipo B', responsable: 'Dibujante 2', dibujante: 'Dibujante 2',
      revision: { resultado: 'aprobado', fecha: '21-11' },
      evidencias: { fotografias: true, croquis: true, informe: true, plano: false }, atraso: false },
    { id: '0377', nombre: 'Pampa Alta', cliente: 'WOM', tipo: 'LVES', comuna: 'Calama · Antofagasta',
      plazo: '24-11-2026', estado: 2, equipo: 'Contratista 1', responsable: 'Contratista 1', dibujante: null, revision: null, atraso: true },
    { id: '0420', nombre: 'Santa Rosa', cliente: 'Entel', tipo: 'Drone', comuna: 'La Granja · Metropolitana',
      plazo: '02-12-2026', estado: 0, equipo: 'Equipo A', responsable: 'Jefe de área', dibujante: null, revision: null, atraso: false }
  ].map(conHistorial);

  // El historial de 0431 se conserva tal como lo muestra el informe (incluye la aprobación del revisor)
  const valle = sitios.find(s => s.id === '0431');
  valle.historial.splice(4, 0, { fecha: '21-11', texto: 'Revisor aprobó el informe', estado: null });
  const geodata = {
    '0412': [-33.0458, -71.6197, 118, '2026-11-28'],
    '0388': [-33.3662, -70.7351, 612, '2026-11-27'],
    '0431': [-33.5104, -70.7528, 486, '2026-11-30'],
    '0377': [-22.4544, -68.9294, 2260, '2026-11-26'],
    '0420': [-33.5319, -70.6287, 570, '2026-12-02']
  };
  sitios.forEach(s => { const [latitud, longitud, elevacion, visitaProgramada] = geodata[s.id] ?? []; Object.assign(s, { latitud, longitud, elevacion, visitaProgramada }); });
  return { sitios };
};

let memoria = null; // respaldo si el navegador bloquea localStorage
let apiActiva = false;

const cargarGeodataEstatico = async () => {
  const base = import.meta.env.BASE_URL || '/';
  const respuesta = await fetch(`${base}data/sites.json`, { cache: 'no-store' });
  if (!respuesta.ok) throw new Error('No se pudo cargar el dataset estático.');
  const sitios = await respuesta.json();
  if (!Array.isArray(sitios) || !sitios.length) throw new Error('El dataset estático está vacío.');
  return sitios;
};

const combinarGeodata = (sitios, geodata) => {
  const porId = new Map(geodata.map(sitio => [sitio.id, sitio]));
  return sitios.map(sitio => {
    const geo = porId.get(sitio.id);
    return geo ? { ...sitio, ...geo } : sitio;
  });
};

export async function hidratarDesdeApi() {
  try {
    const respuesta = await fetch('/api/demo/snapshot', { headers: { Accept: 'application/json' } });
    const remoto = await respuesta.json();
    if (respuesta.ok && remoto.ok && Array.isArray(remoto.sitios) && remoto.sitios.length) {
      guardar({ sitios: remoto.sitios });
      apiActiva = true;
      return true;
    }
  } catch { /* GitHub Pages no tiene backend; continúa con el fallback. */ }
  try {
    const geodata = await cargarGeodataEstatico();
    guardar({ sitios: combinarGeodata(crearSemilla().sitios, geodata) });
  } catch {
    guardar(crearSemilla());
  }
  apiActiva = false;
  return false;
}

export const reagendarSitioLocal = (id, fecha) => {
  const d = datos();
  const sitio = d.sitios.find(item => item.id === id);
  if (!sitio) return null;
  sitio.visitaProgramada = fecha;
  guardar(d);
  return sitio;
};

const persistirAccion = (id, accion, rol) => fetch(`/api/demo/sites/${encodeURIComponent(id)}/actions`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: accion, role: rol })
}).then(r => r.json());

const leer = () => {
  try {
    const bruto = localStorage.getItem(CLAVE);
    return bruto ? JSON.parse(bruto) : null;
  } catch { return null; }
};

const datos = () => leer() ?? memoria ?? (memoria = crearSemilla());

const guardar = d => {
  memoria = d;
  try { localStorage.setItem(CLAVE, JSON.stringify(d)); } catch { /* sin almacenamiento: queda en memoria */ }
};

export const reiniciarDemo = () => {
  memoria = null;
  try { localStorage.removeItem(CLAVE); } catch { /* sin almacenamiento */ }
};

const hoy = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const listarSitios = () => datos().sitios;
export const obtenerSitio = id => listarSitios().find(s => s.id === id) ?? null;

export const buscarExistente = id => {
  const s = obtenerSitio(id);
  if (s) return { nombre: s.nombre, estado: ESTADOS[s.estado] };
  const fuera = SITIOS_FUERA_DE_VISTA[id];
  return fuera ? { nombre: fuera.nombre, estado: ESTADOS[fuera.estado] } : null;
};

const plazoLegible = fecha => {
  const [yyyy, mm, dd] = String(fecha || '').split('-');
  return yyyy && mm && dd ? `${dd}-${mm}-${yyyy}` : '05-12-2026';
};

export const registrarSitio = ({ id, nombre, plazo }) => {
  const d = datos();
  const fechaObjetivo = plazo || '2026-12-05';
  const sitio = {
    id, nombre, cliente: 'Entel', tipo: 'Levantamiento estructural', comuna: 'Puente Alto · Metropolitana',
    plazo: plazoLegible(fechaObjetivo), visitaProgramada: fechaObjetivo, estado: 0, equipo: 'Equipo A', responsable: 'Jefe de área', dibujante: null,
    revision: null, atraso: false,
    historial: [{ fecha: hoy(), texto: 'Jefe registró la asignación', estado: 0 }]
  };
  d.sitios.push(sitio);
  guardar(d);
  if (apiActiva) void fetch('/api/demo/sites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, nombre, plazo: fechaObjetivo }) });
  return sitio;
};

export const accionSiguiente = sitio => {
  if (sitio.estado === 3 && !['TSS Nuevo', 'Survey'].includes(sitio.tipo)) {
    return { id: 'enviar_revision_directa', etiqueta: 'Enviar a revisión', desde: 3, hacia: 6, roles: ['jefe'] };
  }
  if (sitio.estado === 7) {
    return { id: 'corregir', etiqueta: 'Cerrar corrección', desde: 7, hacia: 6, roles: ['jefe', 'terreno', 'dibujante'] };
  }
  return ACCIONES.find(a => a.desde === sitio.estado) ?? null;
};

// Un sitio es "propio" para terreno si es de su equipo, y para dibujante si está asignado a él
export const esPropio = (rol, sitio) => {
  if (rol === 'terreno') return sitio.equipo === ACTORES.terreno;
  if (rol === 'dibujante') return sitio.dibujante === ACTORES.dibujante;
  return true; // jefe y revisor ven todos los sitios
};

// Devuelve null si la acción es válida; si no, el motivo (el equivalente al 403/409 del backend)
export const motivoBloqueo = (rol, sitio, accion) => {
  if (!accion.roles.includes(rol)) return 'Tu rol no puede ejecutar esta acción.';
  if (accion.desde !== sitio.estado) return `La acción requiere el estado «${ESTADOS[accion.desde]}».`;
  if (!esPropio(rol, sitio)) {
    return rol === 'terreno'
      ? `El sitio pertenece a ${sitio.equipo}, no a tu equipo.`
      : 'El sitio no está asignado a ti.';
  }
  const faltantes = requisitosFaltantes(sitio, requisitosPorAccion[accion.id] ?? []);
  if (faltantes.length) {
    return `Acción bloqueada: falta${faltantes.length > 1 ? 'n' : ''} ${faltantes.join(', ')}.`;
  }
  return null;
};

const quienEjecuta = (rol, sitio) => ({
  jefe: 'Jefe', terreno: sitio.equipo, dibujante: ACTORES.dibujante
}[rol]);

const verboHistorial = (accion, rol, sitio) => ({
  programar: 'Jefe programó la visita',
  visita: `${quienEjecuta(rol, sitio)} registró la visita`,
  informe: `${quienEjecuta(rol, sitio)} completó las evidencias`,
  dibujante: `Jefe asignó a ${ACTORES.dibujante}`,
  plano: `${quienEjecuta(rol, sitio)} enlazó PN`,
  enviar_revision: 'Jefe envió el expediente a revisión',
  enviar_revision_directa: 'Jefe envió el expediente a revisión',
  observar: 'Revisor registró correcciones',
  aprobar: 'Revisor aprobó internamente',
  entregar: 'Revisor registró la entrega',
  observacion_cliente: 'Cliente devolvió observaciones',
  aprobar_cliente: 'Cliente aprobó el expediente',
  facturar: 'Jefe registró Facturado',
  anular: 'Jefe anuló el sitio',
  anular_programado: 'Jefe anuló el sitio',
  visita_fallida: `${quienEjecuta(rol, sitio)} registró visita fallida`,
  facturar_fallida: 'Jefe facturó la visita fallida',
  corregir: 'Se cerró la corrección y volvió a revisión'
}[accion.id]);

const responsableTras = (estado, sitio) => [
  'Jefe de área', sitio.equipo, sitio.equipo,
  sitio.tipo === 'LVES' || sitio.tipo === 'Drone' ? 'Revisor' : (sitio.dibujante ?? 'Jefe de área'),
  sitio.dibujante ?? ACTORES.dibujante, 'Jefe de área', 'Revisor',
  sitio.observacionDestino === 'plano' ? (sitio.dibujante ?? ACTORES.dibujante) : sitio.equipo,
  'Jefe de área', 'Revisor', 'Cliente', 'Cliente', 'Jefe de área', 'Jefe de área', sitio.equipo
][estado];

export const aplicarAccion = (id, accionId, rol, detalles = {}) => {
  const d = datos();
  const sitio = d.sitios.find(s => s.id === id);
  const accion = ACCIONES.find(a => a.id === accionId);
  if (!sitio || !accion) return { ok: false, error: 'Sitio o acción inexistente.' };

  const error = motivoBloqueo(rol, sitio, accion);
  if (error) return { ok: false, error };
  if (accion.id === 'visita_fallida' && !detalles.motivo) return { ok: false, error: 'La visita fallida requiere un motivo.' };

  if (accion.id === 'dibujante') sitio.dibujante = ACTORES.dibujante;
  if (accion.id === 'informe') {
    sitio.evidencias = { ...(sitio.evidencias ?? {}), fotografias: true, croquis: true, informe: true };
    if (sitio.tipo === 'TSS Nuevo' && sitio.cliente === 'WOM') sitio.evidencias.fotomontaje = true;
  }
  if (accion.id === 'plano') {
    sitio.evidencias = { ...(sitio.evidencias ?? {}), plano: true };
  }
  if (accion.id === 'observar') sitio.observacionDestino = sitio.observacionDestino || 'terreno';
  if (accion.id === 'corregir') { delete sitio.observacion; delete sitio.observacionDestino; }
  if (accion.id === 'visita_fallida') sitio.motivoVisitaFallida = detalles.motivo;
  sitio.estado = accion.hacia;
  sitio.responsable = responsableTras(accion.hacia, sitio);
  if (accion.hacia >= 6) sitio.atraso = false;
  // Una nueva evidencia limpia el dictamen anterior y permite una nueva ronda.
  if (accion.id === 'informe') { delete sitio.observacion; sitio.revision = null; }
  sitio.historial.push({ fecha: hoy(), texto: verboHistorial(accion, rol, sitio), estado: accion.hacia });
  guardar(d);
  if (apiActiva) void persistirAccion(id, accionId, rol);
  return { ok: true, sitio, desde: ESTADOS[accion.desde], hacia: ESTADOS[accion.hacia] };
};

// Revisión: solo se dictamina en «En revisión»; aprobar habilita la entrega y observar abre una ronda de corrección.
export const revisarInforme = (id, resultado, comentario = '', destino = 'terreno') => {
  const d = datos();
  const sitio = d.sitios.find(s => s.id === id);
  if (!sitio) return { ok: false, error: 'Sitio inexistente.' };
  if (sitio.estado !== 6) {
    return { ok: false, error: `Solo se revisa un plano en «${ESTADOS[6]}»; el sitio está en «${ESTADOS[sitio.estado]}».` };
  }
  const idsRevision = ['fotografias', 'croquis', 'informe', ...(sitio.tipo === 'TSS Nuevo' || sitio.tipo === 'Survey' ? ['plano'] : [])];
  if (sitio.tipo === 'TSS Nuevo' && sitio.cliente === 'WOM') idsRevision.push('fotomontaje');
  const faltantes = requisitosFaltantes(sitio, idsRevision);
  if (faltantes.length) {
    return { ok: false, error: `No se puede revisar: falta${faltantes.length > 1 ? 'n' : ''} ${faltantes.join(', ')}.` };
  }
  if (sitio.revision?.resultado === 'aprobado') {
    return { ok: false, error: `El informe ya fue aprobado el ${sitio.revision.fecha}.` };
  }

  if (resultado === 'aprobar') {
    sitio.revision = { resultado: 'aprobado', fecha: hoy() };
    sitio.estado = 8;
    sitio.responsable = 'Jefe de área';
    sitio.historial.push({ fecha: hoy(), texto: 'Revisor aprobó internamente', estado: 8 });
    guardar(d);
    if (apiActiva) void fetch(`/api/demo/sites/${encodeURIComponent(id)}/review`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'revisor', resultado, comment: comentario, destination: destino }) });
    return { ok: true, sitio, desde: ESTADOS[6], hacia: ESTADOS[8] };
  }

  sitio.revision = { resultado: 'observado', fecha: hoy() };
  sitio.observacion = comentario;
  sitio.observacionDestino = ['terreno', 'plano', 'revisor'].includes(destino) ? destino : 'terreno';
  sitio.estado = 7;
  sitio.responsable = sitio.observacionDestino === 'plano' ? (sitio.dibujante ?? ACTORES.dibujante) : sitio.observacionDestino === 'revisor' ? 'Revisor' : sitio.equipo;
  sitio.historial.push({ fecha: hoy(), texto: 'Revisor registró correcciones', estado: 7 });
  guardar(d);
  if (apiActiva) void fetch(`/api/demo/sites/${encodeURIComponent(id)}/review`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'revisor', resultado, comment: comentario, destination: destino }) });
  return { ok: true, sitio, desde: ESTADOS[6], hacia: ESTADOS[7] };
};

// Contadores del panel: base fija de la maqueta + diferencias de los sitios listados
export const contarPorEstado = () => {
  const ahora = Array(ESTADOS.length).fill(0);
  listarSitios().forEach(s => { ahora[s.estado]++; });
  const inicial = Array(ESTADOS.length).fill(0);
  crearSemilla().sitios.forEach(s => { inicial[s.estado]++; });
  return KPI_BASE.map((base, i) => base - inicial[i] + ahora[i]);
};
