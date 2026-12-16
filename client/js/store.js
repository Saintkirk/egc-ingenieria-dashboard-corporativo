// Estado espejo de la demo. La API persistente es la fuente principal cuando existe;
// localStorage permite abrir las páginas estáticas de GitHub Pages sin servidor.
// Los índices de ESTADOS son identificadores operativos estables: el orden de pantalla
// vive en ordenEstados para que insertar una etapa no cambie el significado de los datos.
import { resolverUsuario, esSitioDe, DIBUJANTES, EQUIPOS } from '../../shared/demo-users.ts';
import { siteDeadline, isOverdue, todayIso, isIsoDate, VISIT_TYPES } from '../../shared/workflow.ts';

const CLAVE = 'egc-demo-v3';

export const FASES_ESTADO = [
  { id: 'planificacion', etiqueta: 'Planificación' },
  { id: 'terreno', etiqueta: 'Terreno' },
  { id: 'produccion', etiqueta: 'Producción' },
  { id: 'revision', etiqueta: 'Revisión' },
  { id: 'cierre', etiqueta: 'Cierre' },
  { id: 'excepciones', etiqueta: 'Excepciones' },
];

export const ROLES_ESTADO = {
  jefe: 'Jefe de área',
  revisor: 'Revisor',
  terreno: 'Equipo de terreno',
  dibujante: 'Dibujante',
};

export const ESTADOS_BASE = [
  { id: 'base-0', nombre: 'Asignado', fase: 'planificacion' },
  { id: 'base-1', nombre: 'Visita programada', fase: 'planificacion' },
  { id: 'base-2', nombre: 'Visitado', fase: 'terreno' },
  { id: 'base-3', nombre: 'Evidencias completas', fase: 'terreno' },
  { id: 'base-4', nombre: 'En dibujo', fase: 'produccion' },
  { id: 'base-5', nombre: 'Plano listo', fase: 'produccion' },
  { id: 'base-6', nombre: 'En revisión', fase: 'revision' },
  { id: 'base-7', nombre: 'En corrección', fase: 'revision' },
  { id: 'base-8', nombre: 'Aprobado interno', fase: 'revision' },
  { id: 'base-9', nombre: 'Entregado', fase: 'cierre' },
  { id: 'base-10', nombre: 'Con observaciones del cliente', fase: 'cierre' },
  { id: 'base-11', nombre: 'Aprobado por el cliente', fase: 'cierre' },
  { id: 'base-12', nombre: 'Facturado', fase: 'cierre' },
  { id: 'base-13', nombre: 'Anulado', fase: 'excepciones' },
  { id: 'base-14', nombre: 'Visita fallida', fase: 'excepciones' },
];

// ESTADOS conserva posiciones históricas para las acciones y los registros existentes.
export const ESTADOS = ESTADOS_BASE.map(estado => estado.nombre);
const catalogoPorIndice = [...ESTADOS_BASE];

// Identidades por defecto de la demo (datos antiguos y semillas). La propiedad de cada sitio
// se decide con el usuario de la sesión: ver esSitioDe en shared/demo-users.ts.
export const ACTORES = { terreno: 'Equipo A', dibujante: 'Dibujante 2' };
export const EQUIPOS_TERRENO = ['Equipo A', 'Equipo B'];
export const CLAVE_EQUIPO_TERRENO = 'egc-demo-equipo-terreno';
export { DIBUJANTES, EQUIPOS };

export const COMUNAS_COORDENADAS = {
  'Puente Alto · Metropolitana': [-33.6117, -70.5758, 680],
  'Santiago · Metropolitana': [-33.4489, -70.6693, 570],
  'Maipú · Metropolitana': [-33.5104, -70.7528, 486],
  'Quilicura · Metropolitana': [-33.3662, -70.7351, 612],
  'La Granja · Metropolitana': [-33.5319, -70.6287, 570],
  'Las Condes · Metropolitana': [-33.4167, -70.5833, 745],
  'Providencia · Metropolitana': [-33.4314, -70.6093, 610],
  'Valparaíso · Valparaíso': [-33.0458, -71.6197, 118],
  'Viña del Mar · Valparaíso': [-33.0245, -71.5518, 22],
  'Calama · Antofagasta': [-22.4544, -68.9294, 2260],
  'Antofagasta · Antofagasta': [-23.6509, -70.3975, 40],
  'La Serena · Coquimbo': [-29.9027, -71.2519, 28],
  "Rancagua · O'Higgins": [-34.1708, -70.7444, 517],
  'Concepción · Biobío': [-36.8201, -73.0444, 15],
  'Temuco · La Araucanía': [-38.7359, -72.5904, 114],
  'Puerto Montt · Los Lagos': [-41.4693, -72.9424, 14],
};

const normalizarBusqueda = valor => String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function coordenadasPorComuna(comuna) {
  const buscado = normalizarBusqueda(comuna);
  if (!buscado) return null;
  for (const [clave, coords] of Object.entries(COMUNAS_COORDENADAS)) {
    const [nombreComuna] = clave.split('·');
    if (normalizarBusqueda(clave) === buscado || buscado.includes(normalizarBusqueda(nombreComuna))) {
      return { latitud: coords[0], longitud: coords[1], elevacion: coords[2] };
    }
  }
  return null;
}

export function resolverCoordenadas({ comuna, latitud, longitud, elevacion } = {}) {
  const lat = Number(latitud);
  const lng = Number(longitud);
  const base = coordenadasPorComuna(comuna) ?? { latitud: -33.4489, longitud: -70.6693, elevacion: 570 };
  const latValida = Number.isFinite(lat) && lat !== 0 && lat >= -90 && lat <= 90;
  const lngValida = Number.isFinite(lng) && lng !== 0 && lng >= -180 && lng <= 180;
  const elev = Number(elevacion);
  return {
    latitud: latValida ? Number(lat.toFixed(5)) : base.latitud,
    longitud: lngValida ? Number(lng.toFixed(5)) : base.longitud,
    elevacion: Number.isFinite(elev) && elev >= 0 ? Math.round(elev) : base.elevacion,
  };
}

let equipoTerrenoMemoria = 'Equipo A';
export function obtenerEquipoTerrenoActivo() {
  try {
    const guardado = localStorage.getItem(CLAVE_EQUIPO_TERRENO);
    if (EQUIPOS_TERRENO.includes(guardado)) {
      equipoTerrenoMemoria = guardado;
      return guardado;
    }
  } catch { /* respaldo en memoria */ }
  return equipoTerrenoMemoria;
}

export function fijarEquipoTerrenoActivo(equipo) {
  if (!EQUIPOS_TERRENO.includes(equipo)) return obtenerEquipoTerrenoActivo();
  equipoTerrenoMemoria = equipo;
  try { localStorage.setItem(CLAVE_EQUIPO_TERRENO, equipo); } catch { /* respaldo en memoria */ }
  return equipo;
}
export const REQUISITOS = [
  { id: 'fotografias', etiqueta: 'Fotografías de terreno' }, { id: 'croquis', etiqueta: 'Croquis de terreno' },
  { id: 'informe', etiqueta: 'Informe de visita (Excel)' }, { id: 'dibujante', etiqueta: 'Dibujante asignado' },
  { id: 'plano', etiqueta: 'Plano PN (DWG y PDF)' }, { id: 'fotomontaje', etiqueta: 'Fotomontaje (FM)' },
  { id: 'revision', etiqueta: 'Dictamen interno aprobado' }
];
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
  { id: 'derivar_observacion_cliente', etiqueta: 'Derivar corrección del cliente', desde: 10, hacia: 7, roles: ['revisor'] },
  { id: 'facturar', etiqueta: 'Facturar', desde: 11, hacia: 12, roles: ['jefe'] },
  { id: 'anular', etiqueta: 'Anular sitio', desde: 0, hacia: 13, roles: ['jefe'] },
  { id: 'anular_programado', etiqueta: 'Anular sitio', desde: 1, hacia: 13, roles: ['jefe'] },
  { id: 'visita_fallida', etiqueta: 'Registrar visita fallida', desde: 1, hacia: 14, roles: ['jefe', 'terreno'] },
  { id: 'visita_fallida_visitado', etiqueta: 'Registrar visita fallida', desde: 2, hacia: 14, roles: ['jefe', 'terreno'] },
  { id: 'facturar_fallida', etiqueta: 'Facturar visita fallida', desde: 14, hacia: 12, roles: ['jefe'] }
];

const SITIOS_FUERA_DE_VISTA = { '0399': { nombre: 'Los Pinos', estado: 5 }, '0365': { nombre: 'El Mirador', estado: 6 } };
const FECHAS_SEMILLA = ['10-11', '12-11', '19-11', '20-11', '22-11', '23-11', '24-11', '24-11'];
const textoHistorial = (estado, s) => ['Jefe registró la asignación', 'Jefe programó la visita', `${s.equipo} registró la visita`, `${s.equipo} completó las evidencias`, `Jefe asignó a ${s.dibujante ?? ACTORES.dibujante}`, `${s.dibujante ?? ACTORES.dibujante} enlazó PN`, 'Jefe envió el expediente a revisión', 'Revisor registró correcciones', 'Revisor aprobó internamente', 'Revisor registró la entrega', 'Cliente devolvió observaciones', 'Cliente aprobó el expediente', 'Jefe registró la facturación', 'Jefe anuló el sitio', `${s.equipo} registró visita fallida`][estado];
const indicePorId = (d, id) => catalogoPorIndice.findIndex(estado => estado.id === id);
const esPersonalizado = estado => Boolean(estado?.personalizado || String(estado?.id).startsWith('custom-'));
const customStates = d => (Array.isArray(d?.estados) ? d.estados : []).filter(esPersonalizado);
const canonTexto = valor => String(valor ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
export const normalizarCliente = valor => {
  const clave = canonTexto(valor);
  if (clave === 'ENTEL') return 'Entel';
  if (clave === 'WOM') return 'WOM';
  return String(valor ?? '').trim();
};

// Plazo = visita realizada + 7 días (proyectado desde la programada mientras no hay visita).
// El atraso se calcula, no se guarda a mano: ver isOverdue en shared/workflow.ts.
export const plazoDelSitio = sitio => siteDeadline({ completed: sitio?.visitaRealizada, scheduled: sitio?.visitaProgramada });
const estadoOperativoCrudo = sitio => Number.isInteger(sitio?.estadoBase) ? sitio.estadoBase : (Number(sitio?.estado) < ESTADOS_BASE.length ? Number(sitio.estado) : null);
const fechaLegible = iso => { const [yyyy, mm, dd] = String(iso).split('-'); return `${dd}-${mm}-${yyyy}`; };
function calcularPlazoYAtraso(sitio, hoyIso = todayIso()) {
  const estado = estadoOperativoCrudo(sitio);
  // Datos anteriores a esta regla: un sitio ya visitado sin fecha real usa la programada.
  if (!sitio.visitaRealizada && estado !== null && estado >= 2 && estado <= 12 && isIsoDate(sitio.visitaProgramada)) sitio.visitaRealizada = sitio.visitaProgramada;
  const plazo = plazoDelSitio(sitio);
  if (plazo) sitio.plazo = fechaLegible(plazo);
  sitio.atraso = isOverdue(estado, plazo, hoyIso);
}

function normalizarDatos(d) {
  const datos = d && Array.isArray(d.sitios) ? d : { sitios: [] };
  (Array.isArray(datos.estados) ? datos.estados : []).forEach(estado => {
    if (estado.responsableRol === 'contratista') estado.responsableRol = 'terreno';
  });
  datos.sitios.forEach(sitio => {
    if (typeof sitio.cliente === 'string' && sitio.cliente.trim()) sitio.cliente = normalizarCliente(sitio.cliente);
    if (sitio.equipo === 'Contratista 1') sitio.equipo = ACTORES.terreno;
    if (sitio.responsable === 'Contratista 1') sitio.responsable = sitio.equipo || ACTORES.terreno;
    (Array.isArray(sitio.historial) ? sitio.historial : []).forEach(item => {
      if (typeof item.texto === 'string') item.texto = item.texto.replaceAll('Contratista 1', ACTORES.terreno);
      if (item.actor === 'Contratista 1') item.actor = ACTORES.terreno;
      if (item.rol === 'contratista') item.rol = 'terreno';
    });
    (Array.isArray(sitio.archivos) ? sitio.archivos : []).forEach(archivo => {
      if (archivo.registradoPor === 'Contratista 1') archivo.registradoPor = ACTORES.terreno;
      if (archivo.registradoPor === 'contratista') archivo.registradoPor = 'terreno';
    });
  });
  const personalizados = customStates(datos).filter(estado =>
    typeof estado.nombre === 'string' && estado.nombre.trim() &&
    FASES_ESTADO.some(fase => fase.id === estado.fase) &&
    Object.hasOwn(ROLES_ESTADO, estado.responsableRol)
  );
  datos.sitios.forEach(sitio => {
    if (Number(sitio.estado) === 7) {
      let destino = sitio.observacionDestino === 'plano' ? 'dibujante' : sitio.observacionDestino;
      if (!['terreno', 'dibujante'].includes(destino)) destino = sitio.dibujante && sitio.responsable === sitio.dibujante ? 'dibujante' : 'terreno';
      if (destino === 'dibujante' && !sitio.dibujante) destino = 'terreno';
      sitio.observacionDestino = destino;
      sitio.responsable = destino === 'dibujante' ? sitio.dibujante : sitio.equipo;
      if (destino === 'dibujante' && sitio.correccionPendiente !== false) sitio.correccionPendiente = true;
    }
    if (Number(sitio.estado) === 10 && sitio.responsable === 'Cliente') sitio.responsable = 'Revisor';
    calcularPlazoYAtraso(sitio);
  });
  const guardadosPorId = new Map((Array.isArray(datos.estados) ? datos.estados : []).map(e => [e.id, e]));
  const baseNormalizados = ESTADOS_BASE.map(base => {
    const guardado = guardadosPorId.get(base.id);
    if (!guardado) return { ...base };
    const nombre = typeof guardado.nombre === 'string' && guardado.nombre.trim() ? guardado.nombre.trim().slice(0, 64) : base.nombre;
    const fase = FASES_ESTADO.some(f => f.id === guardado.fase) ? guardado.fase : base.fase;
    const subtitulo = typeof guardado.subtitulo === 'string' ? guardado.subtitulo.trim().slice(0, 120) : base.subtitulo;
    return { ...base, nombre, fase, subtitulo };
  });
  datos.estados = [...baseNormalizados, ...personalizados];
  const ids = datos.estados.map(estado => estado.id);
  const ordenGuardado = Array.isArray(datos.ordenEstados) ? datos.ordenEstados : [];
  const orden = ordenGuardado.filter((id, index) => ids.includes(id) && ordenGuardado.indexOf(id) === index);
  datos.ordenEstados = [...orden, ...ids.filter(id => !orden.includes(id))];
  return datos;
}

function sincronizarCatalogo(d) {
  const datos = normalizarDatos(d);
  const estados = datos.estados;
  catalogoPorIndice.splice(0, catalogoPorIndice.length, ...estados);
  ESTADOS.splice(0, ESTADOS.length, ...estados.map(estado => estado.nombre));
}

export const ESTADOS_SIN_ATRASO = new Set([9, 11, 12, 13, 14]);
export const VENTANA_REVERSION_FALLIDA_MS = 60 * 60 * 1000;

export const esVisitaFallida = sitio => Boolean(
  Number(sitio?.estado) === 14
  || sitio?.motivoVisitaFallida
  || sitio?.facturacion?.tipo === 'visita_fallida'
);

export function tiempoRestanteReversionFallida(sitio, ahora = Date.now()) {
  if (Number(sitio?.estado) !== 14) return 0;
  const registradaEn = Number(sitio?.visitaFallidaRegistradaEn);
  if (!Number.isFinite(registradaEn) || registradaEn <= 0) return 0;
  const restante = (registradaEn + VENTANA_REVERSION_FALLIDA_MS) - ahora;
  return restante > 0 ? restante : 0;
}

export function puedeRevertirVisitaFallida(actor, sitio, ahora = Date.now()) {
  const usuario = resolverActorConEquipo(actor);
  if (!usuario || !['terreno', 'jefe'].includes(usuario.rol)) return false;
  if (!sitio || !esPropio(actor, sitio)) return false;
  return tiempoRestanteReversionFallida(sitio, ahora) > 0;
}

function parsearPlazoLocal(valor) {
  const texto = String(valor ?? '').trim();
  if (!texto) return null;
  let year; let month; let day;
  const iso = texto.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const dmy = texto.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (iso) [, year, month, day] = iso.map(Number);
  else if (dmy) [, day, month, year] = dmy.map(Number);
  else return null;
  const fecha = new Date(year, month - 1, day);
  if (fecha.getFullYear() !== year || fecha.getMonth() !== month - 1 || fecha.getDate() !== day) return null;
  return fecha;
}

export function calcularAtrasoSitio(sitio, referencia = new Date()) {
  const estadoBase = Number.isInteger(sitio?.estadoBase)
    ? sitio.estadoBase
    : Number(sitio?.estado) < ESTADOS_BASE.length ? Number(sitio.estado) : null;
  if (estadoBase !== null && ESTADOS_SIN_ATRASO.has(estadoBase)) return false;
  const fechaPlazo = parsearPlazoLocal(sitio?.plazo);
  if (!fechaPlazo) return Boolean(sitio?.atraso);
  const hoyLocal = new Date(referencia.getFullYear(), referencia.getMonth(), referencia.getDate());
  return fechaPlazo < hoyLocal;
}

function fechaRelativa(dias, referencia = new Date()) {
  const fecha = new Date(referencia.getFullYear(), referencia.getMonth(), referencia.getDate() + dias);
  const yyyy = String(fecha.getFullYear()).padStart(4, '0');
  const mm = String(fecha.getMonth() + 1).padStart(2, '0');
  const dd = String(fecha.getDate()).padStart(2, '0');
  return { iso: `${yyyy}-${mm}-${dd}`, dmy: `${dd}-${mm}-${yyyy}` };
}
const conHistorial = s => { s.historial = Array.from({ length: s.estado + 1 }, (_, i) => ({ fecha: FECHAS_SEMILLA[i], texto: textoHistorial(i, s), estado: i })); return s; };
const crearSemilla = (referencia = new Date()) => {
  const v0412 = fechaRelativa(-10, referencia);
  const v0388 = fechaRelativa(-9, referencia);
  const v0431 = fechaRelativa(-2, referencia);
  const v0377 = fechaRelativa(-10, referencia);
  const v0420 = fechaRelativa(2, referencia);
  const sitios = [
    { id: '0412', nombre: 'Cerro Alegre', cliente: 'WOM', nemonico: '0412', alternativa: 'A', intento: 1, tipo: 'TSS Nuevo', comuna: 'Valparaíso · Valparaíso', plazo: v0412.dmy, estado: 1, equipo: 'Equipo A', responsable: 'Equipo A', dibujante: null, revision: null, montoAdjudicado: 480000, montoFacturar: 480000, atraso: true },
    { id: '0388', nombre: 'Lomas Norte', cliente: 'WOM', nemonico: '0388', alternativa: 'A', intento: 1, tipo: 'TSS Nuevo', comuna: 'Quilicura · Metropolitana', plazo: v0388.dmy, estado: 6, equipo: 'Equipo A', responsable: 'Revisor', dibujante: 'Dibujante 2', revision: null, montoAdjudicado: 520000, montoFacturar: 520000, evidencias: { fotografias: true, croquis: true, informe: true, plano: true, fotomontaje: true }, archivos: [{ tipo: 'plano', nombre: 'PN-0388-revision-1.pdf', url: 'demo://egc/0388/plano/v1', version: 1, registradoPor: 'Dibujante 2' }], atraso: true },
    { id: '0431', nombre: 'Valle Sur', cliente: 'Entel', nemonico: '0431', alternativa: 'A', intento: 1, tipo: 'Survey', comuna: 'Maipú · Metropolitana', plazo: v0431.dmy, estado: 4, equipo: 'Equipo B', responsable: 'Dibujante 2', dibujante: 'Dibujante 2', revision: { resultado: 'aprobado', fecha: '21-11' }, montoAdjudicado: 360000, montoFacturar: 360000, evidencias: { fotografias: true, croquis: true, informe: true, plano: false }, atraso: false },
    { id: '0377', nombre: 'Pampa Alta', cliente: 'WOM', nemonico: '0377', alternativa: 'A', intento: 1, tipo: 'LVES', comuna: 'Calama · Antofagasta', plazo: v0377.dmy, estado: 2, equipo: 'Equipo A', responsable: 'Equipo A', dibujante: null, revision: null, montoAdjudicado: 290000, montoFacturar: 290000, atraso: true },
    { id: '0420', nombre: 'Santa Rosa', cliente: 'Entel', nemonico: '0420', alternativa: 'A', intento: 1, tipo: 'Drone', comuna: 'La Granja · Metropolitana', plazo: v0420.dmy, estado: 0, equipo: 'Equipo A', responsable: 'Jefe de área', dibujante: null, revision: null, montoAdjudicado: 240000, montoFacturar: 240000, atraso: false }
  ].map(conHistorial);
  const valle = sitios.find(s => s.id === '0431'); valle.historial.splice(4, 0, { fecha: '21-11', texto: 'Revisor aprobó el informe', estado: null });
  const geodata = {
    '0412': [-33.0458, -71.6197, 118, v0412.iso, null],
    '0388': [-33.3662, -70.7351, 612, v0388.iso, v0388.iso],
    '0431': [-33.5104, -70.7528, 486, v0431.iso, v0431.iso],
    '0377': [-22.4544, -68.9294, 2260, v0377.iso, v0377.iso],
    '0420': [-33.5319, -70.6287, 570, v0420.iso, null],
  };
  sitios.forEach(s => {
    const [latitud, longitud, elevacion, visitaProgramada, visitaRealizada] = geodata[s.id] ?? [];
    Object.assign(s, { latitud, longitud, elevacion, visitaProgramada, visitaRealizada });
  });
  return normalizarDatos({ sitios, estados: ESTADOS_BASE, ordenEstados: ESTADOS_BASE.map(estado => estado.id) });
};

let memoria = null;
let apiActiva = false;
const cargarGeodataEstatico = async () => { const base = import.meta.env.BASE_URL || '/'; const r = await fetch(`${base}data/sites.json`, { cache: 'no-store' }); if (!r.ok) throw new Error('No se pudo cargar el dataset estático.'); const s = await r.json(); if (!Array.isArray(s) || !s.length) throw new Error('El dataset estático está vacío.'); return s; };
const combinarGeodata = (sitios, geodata) => { const m = new Map(geodata.map(s => [s.id, s])); return sitios.map(s => m.has(s.id) ? { ...m.get(s.id), ...s } : s); };
const leer = () => { try { const bruto = localStorage.getItem(CLAVE); return bruto ? JSON.parse(bruto) : null; } catch { return null; } };
const datos = () => {
  const base = leer() ?? memoria ?? crearSemilla();
  const previo = JSON.stringify(base);
  const actual = normalizarDatos(base);
  memoria = actual;
  sincronizarCatalogo(actual);
  if (JSON.stringify(actual) !== previo) { try { localStorage.setItem(CLAVE, JSON.stringify(actual)); } catch { /* respaldo en memoria */ } }
  return actual;
};
const guardar = d => {
  const actual = normalizarDatos(d);
  sincronizarCatalogo(actual);
  memoria = actual;
  try { localStorage.setItem(CLAVE, JSON.stringify(actual)); } catch { /* respaldo en memoria */ }
};

export async function hidratarDesdeApi() {
  const local = leer();
  const configuracionLocal = normalizarDatos(local ?? crearSemilla());
  try {
    const r = await fetch('/api/demo/snapshot', { headers: { Accept: 'application/json' } });
    const remoto = await r.json();
    if (r.ok && remoto.ok && Array.isArray(remoto.sitios) && remoto.sitios.length) {
      // Con etapas personalizadas, los avances son locales en esta demo; no los reemplaza el snapshot de API.
      const sitios = customStates(configuracionLocal).length && local?.sitios?.length ? local.sitios : remoto.sitios;
      guardar({ ...remoto, sitios, estados: configuracionLocal.estados, ordenEstados: configuracionLocal.ordenEstados });
      apiActiva = true;
      return true;
    }
  } catch { /* GitHub Pages no tiene backend */ }
  try {
    if (local?.sitios?.length) guardar({ ...configuracionLocal, sitios: combinarGeodata(local.sitios, await cargarGeodataEstatico()) });
    else guardar({ ...crearSemilla(), sitios: combinarGeodata(crearSemilla().sitios, await cargarGeodataEstatico()) });
  } catch { if (!leer()?.sitios?.length) guardar(crearSemilla()); }
  apiActiva = false;
  return false;
}

// --- Programación y reagendamiento de la visita (HU2) ------------------------
// El jefe fija fecha y equipo al programar, y puede reagendar mientras la visita
// no se realiza (estado «Visita programada»). El plazo proyectado se mueve solo.
const ESTADO_VISITA_PROGRAMADA = 1;
const validarProgramacion = ({ fecha, equipo }) => {
  if (!isIsoDate(fecha)) return 'La fecha de la visita debe tener formato AAAA-MM-DD.';
  if (fecha < todayIso()) return 'La visita no puede programarse en una fecha pasada.';
  if (!EQUIPOS.includes(equipo)) return 'Selecciona un equipo de terreno válido.';
  return null;
};
const persistirReagendamiento = (id, usuario, fecha, equipo) => fetch(`/api/demo/sites/${encodeURIComponent(id)}/reschedule`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ fecha, equipo, user: usuario.id, role: usuario.rol }),
}).then(r => r.json());

export const reagendarVisita = (id, { fecha, equipo } = {}, actor = 'jefe') => {
  const usuario = resolverUsuario(actor);
  if (usuario?.rol !== 'jefe') return { ok: false, error: 'Solo el jefe de área puede reagendar una visita.' };
  const d = datos(); const sitio = d.sitios.find(s => s.id === id);
  if (!sitio) return { ok: false, error: 'Sitio inexistente.' };
  if (Number(sitio.estado) !== ESTADO_VISITA_PROGRAMADA) return { ok: false, error: `Solo se reagenda una visita programada que aún no se realiza; el sitio está en «${estadoNombre(sitio.estado)}».` };
  const equipoFinal = equipo || sitio.equipo;
  const error = validarProgramacion({ fecha, equipo: equipoFinal });
  if (error) return { ok: false, error };
  if (fecha === sitio.visitaProgramada && equipoFinal === sitio.equipo) return { ok: false, error: 'La visita ya está programada para esa fecha y ese equipo.' };
  const anterior = sitio.visitaProgramada ? `${sitio.visitaProgramada} · ${sitio.equipo}` : 'sin fecha';
  sitio.visitaProgramada = fecha;
  sitio.equipo = equipoFinal;
  sitio.responsable = equipoFinal;
  sitio.reagendamientos = (Number(sitio.reagendamientos) || 0) + 1;
  sitio.historial.push({ fecha: hoy(), texto: `Jefe reagendó la visita para ${fecha} · ${equipoFinal} (antes ${anterior})`, estado: null });
  guardar(d);
  const remote = apiActiva && !customStates(d).length;
  if (remote) void persistirReagendamiento(id, usuario, fecha, equipoFinal);
  return { ok: true, sitio, remote };
};

// --- Edición de un sitio por el jefe ----------------------------------------
// La identidad (cliente, nemónico, alternativa, intento) no se edita: es la clave
// única que evita duplicados. Tipo de visita y equipo solo cambian antes de la
// visita, porque definen los entregables y quién la hace. Facturado y Anulado
// quedan cerrados.
const ESTADOS_CERRADOS = [12, 13];
export const CAMPOS_EDITABLES = { nombre: 'Nombre', comuna: 'Comuna / región', tipo: 'Tipo de visita', equipo: 'Equipo', montoFacturar: 'Monto a facturar' };
const normalizarMonto = valor => (valor === null || valor === '' ? null : Number(valor));
const textoValor = (campo, valor) => campo === 'montoFacturar' ? (Number(valor) > 0 ? formatearMonto(valor) : 'sin monto') : String(valor ?? '');
const persistirEdicion = (id, usuario, cambios) => fetch(`/api/demo/sites/${encodeURIComponent(id)}`, {
  method: 'PATCH', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ ...cambios, user: usuario.id, role: usuario.rol }),
}).then(r => r.json());

export const puedeEditarCampo = (sitio, campo) => {
  const estado = estadoOperativoCrudo(sitio);
  if (ESTADOS_CERRADOS.includes(Number(sitio?.estado))) return false;
  if (campo === 'tipo' || campo === 'equipo') return estado !== null && estado <= 1;
  return Object.hasOwn(CAMPOS_EDITABLES, campo);
};

export const editarSitio = (id, entrada = {}, actor = 'jefe') => {
  const usuario = resolverUsuario(actor);
  if (usuario?.rol !== 'jefe') return { ok: false, error: 'Solo el jefe de área puede editar un sitio.' };
  const d = datos(); const sitio = d.sitios.find(s => s.id === id);
  if (!sitio) return { ok: false, error: 'Sitio inexistente.' };
  if (ESTADOS_CERRADOS.includes(Number(sitio.estado))) return { ok: false, error: `Un sitio en «${estadoNombre(sitio.estado)}» ya no se edita.` };
  const propuesta = {};
  for (const campo of Object.keys(CAMPOS_EDITABLES)) {
    if (entrada[campo] === undefined) continue;
    propuesta[campo] = campo === 'montoFacturar' ? normalizarMonto(entrada[campo]) : String(entrada[campo]).trim().replace(/\s+/g, ' ');
  }
  if ('nombre' in propuesta && (!propuesta.nombre || propuesta.nombre.length > 80)) return { ok: false, error: 'El nombre es obligatorio y admite hasta 80 caracteres.' };
  if ('comuna' in propuesta && (!propuesta.comuna || propuesta.comuna.length > 80)) return { ok: false, error: 'La comuna es obligatoria y admite hasta 80 caracteres.' };
  if ('tipo' in propuesta && !VISIT_TYPES.includes(propuesta.tipo)) return { ok: false, error: 'Selecciona un tipo de visita válido.' };
  if ('equipo' in propuesta && !EQUIPOS.includes(propuesta.equipo)) return { ok: false, error: 'Selecciona un equipo de terreno válido.' };
  if ('montoFacturar' in propuesta && propuesta.montoFacturar !== null && !(Number.isInteger(propuesta.montoFacturar) && propuesta.montoFacturar > 0)) return { ok: false, error: 'El monto debe ser un número entero positivo, o quedar vacío.' };
  const cambios = Object.keys(propuesta).filter(campo => (propuesta[campo] ?? null) !== (sitio[campo] ?? null));
  if (!cambios.length) return { ok: false, error: 'No hay cambios para guardar.' };
  const bloqueado = cambios.find(campo => !puedeEditarCampo(sitio, campo));
  if (bloqueado) return { ok: false, error: `${CAMPOS_EDITABLES[bloqueado]} solo se puede cambiar antes de registrar la visita.` };
  const detalle = cambios.map(campo => `${CAMPOS_EDITABLES[campo].toLowerCase()}: ${textoValor(campo, sitio[campo])} → ${textoValor(campo, propuesta[campo])}`).join('; ');
  cambios.forEach(campo => { sitio[campo] = propuesta[campo]; });
  if (cambios.includes('montoFacturar')) sitio.montoAdjudicado = propuesta.montoFacturar;
  if (cambios.includes('equipo') && Number(sitio.estado) === 1) sitio.responsable = sitio.equipo;
  sitio.historial.push({ fecha: hoy(), texto: `Jefe editó el sitio (${detalle})`, estado: null });
  guardar(d);
  const remote = apiActiva && !customStates(d).length;
  if (remote) void persistirEdicion(id, usuario, Object.fromEntries(cambios.map(campo => [campo, propuesta[campo]])));
  return { ok: true, sitio, cambios, remote };
};

export const reagendarSitioLocal = (id, fecha) => { const d = datos(); const s = d.sitios.find(item => item.id === id); if (!s) return null; s.visitaProgramada = fecha; guardar(d); return s; };
const persistirAccion = (id, accion, usuario, detalles = {}) => fetch(`/api/demo/sites/${encodeURIComponent(id)}/actions`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ action: accion, role: usuario.rol, user: usuario.id, comment: detalles.comentario ?? detalles.motivo, destination: detalles.destino, amount: detalles.montoFacturar, drafter: detalles.dibujante, visitDate: detalles.fechaVisita, scheduledDate: detalles.fechaProgramada, team: detalles.equipo })
}).then(r => r.json());
export const persistirRevision = async (id, resultado, comentario, destino) => {
  if (!apiActiva) return { ok: true, remote: false };
  if (customStates(datos()).length) return { ok: true, remote: false, localOnly: true };
  try {
    const response = await fetch(`/api/demo/sites/${encodeURIComponent(id)}/review`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'revisor', resultado, comment: comentario, destination: destino }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.ok === false) return { ok: false, error: payload.error || `La API respondió ${response.status}.` };
    return { ok: true, remote: true };
  } catch { return { ok: false, error: 'No fue posible conectar con la API demo.' }; }
};

export const reiniciarDemo = () => {
  memoria = null;
  apiActiva = false;
  equipoTerrenoMemoria = 'Equipo A';
  try {
    localStorage.removeItem(CLAVE);
    localStorage.removeItem(CLAVE_EQUIPO_TERRENO);
    localStorage.removeItem('egc-notif-leidas');
  } catch { /* sin almacenamiento */ }
  sincronizarCatalogo(crearSemilla());
};

export const listarEstados = () => {
  const d = datos();
  const indices = new Map(d.ordenEstados.map((id, i) => [id, i]));
  return catalogoPorIndice.map((estado, index) => ({ ...estado, index, posicion: (indices.get(estado.id) ?? index) + 1, personalizado: esPersonalizado(estado) }))
    .sort((a, b) => a.posicion - b.posicion);
};
export const obtenerEstado = estado => Number.isInteger(Number(estado)) ? (catalogoPorIndice[Number(estado)] ?? null) : null;
export const obtenerEstadoOperativo = sitio => {
  if (Number.isInteger(sitio?.estadoBase)) return sitio.estadoBase;
  return Number(sitio?.estado) < ESTADOS_BASE.length ? Number(sitio.estado) : null;
};
export const indicesPorFase = fase => listarEstados().filter(estado => estado.fase === fase).map(estado => estado.index);
export const estadoPorNombre = nombre => listarEstados().find(estado => estado.nombre === nombre) ?? null;

const hoy = () => { const d = new Date(); return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
export const listarSitios = () => datos().sitios;
export const obtenerSitio = id => listarSitios().find(s => s.id === id) ?? null;
export const buscarExistente = identidad => {
  const key = typeof identidad === 'string' ? { id: identidad } : identidad;
  const s = listarSitios().find(item => (
    key.id
      ? canonTexto(item.id) === canonTexto(key.id)
      : canonTexto(item.cliente) === canonTexto(key.cliente)
        && canonTexto(item.nemonico) === canonTexto(key.nemonico)
        && canonTexto(item.alternativa) === canonTexto(key.alternativa)
        && Number(item.intento) === Number(key.intento)
  ));
  if (s) return { nombre: s.nombre, estado: ESTADOS[s.estado], id: s.id };
  const fuera = typeof identidad === 'string' ? SITIOS_FUERA_DE_VISTA[identidad] : null;
  return fuera ? { nombre: fuera.nombre, estado: ESTADOS[fuera.estado] } : null;
};
const plazoLegible = fecha => { const [yyyy, mm, dd] = String(fecha || '').split('-'); return yyyy && mm && dd ? `${dd}-${mm}-${yyyy}` : '05-12-2026'; };
// Monto a facturar: vacío = sin monto; si no, un entero positivo en CLP.
export const montoValido = valor => valor === null || valor === undefined || valor === '' || (Number.isInteger(Number(valor)) && Number(valor) > 0);
export const formatearMonto = valor => Number(valor) > 0 ? `$${Number(valor).toLocaleString('es-CL')}` : 'Sin monto';

export const registrarSitio = ({ id, nombre, cliente, nemonico, alternativa, intento, tipo, comuna, equipo, plazo, montoFacturar = null, latitud, longitud, elevacion }) => {
  if (!EQUIPOS.includes(equipo)) throw new Error(`Equipo no válido: ${equipo}`);
  if (!montoValido(montoFacturar)) throw new Error(`Monto no válido: ${montoFacturar}`);
  const monto = montoFacturar === null || montoFacturar === '' ? null : Number(montoFacturar);
  const d = datos(); const fechaObjetivo = plazo || '2026-12-05';
  const clienteCanonico = normalizarCliente(cliente);
  const nemonicoCanonico = canonTexto(nemonico);
  const alternativaCanonica = canonTexto(alternativa);
  const coords = resolverCoordenadas({ comuna, latitud, longitud, elevacion });
  const sitio = { id, nombre, cliente: clienteCanonico, nemonico: nemonicoCanonico, alternativa: alternativaCanonica, intento: Number(intento), tipo, comuna, ...coords, plazo: plazoLegible(fechaObjetivo), visitaProgramada: fechaObjetivo, estado: 0, equipo, responsable: 'Jefe de área', dibujante: null, revision: null, atraso: false, montoFacturar: monto, ...(monto ? { montoAdjudicado: monto } : {}), evidencias: {}, archivos: [], historial: [{ fecha: hoy(), texto: monto ? `Jefe registró la asignación con monto ${formatearMonto(monto)}` : 'Jefe registró la asignación', estado: 0 }] };
  d.sitios.push(sitio); guardar(d);
  if (apiActiva) void fetch('/api/demo/sites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, nombre, cliente: clienteCanonico, nemonico: nemonicoCanonico, alternativa: alternativaCanonica, intento, tipo, comuna, equipo, plazo: fechaObjetivo, montoFacturar: monto, ...coords }) });
  return sitio;
};
export const registrarEvidencia = (id, tipo, nombre, actor = 'jefe', extras = {}) => {
  const usuario = resolverActorConEquipo(actor);
  if (!usuario) return { ok: false, error: 'Usuario de la sesión no reconocido.' };
  const rol = usuario.rol;
  const permitidos = ['fotografias', 'croquis', 'informe', 'plano', 'fotomontaje'];
  if (!permitidos.includes(tipo)) return { ok: false, error: 'Tipo de evidencia no permitido.' };
  const d = datos(); const s = d.sitios.find(item => item.id === id);
  if (!s) return { ok: false, error: 'Sitio inexistente.' };
  const estado = Number(s.estado);
  const asignado = rol === 'jefe' || (rol === 'revisor' && tipo === 'fotomontaje') || (['terreno', 'dibujante'].includes(rol) && esSitioDe(usuario, s));
  const enEtapa = tipo === 'plano'
    ? [4, 7].includes(estado) && (estado !== 7 || s.observacionDestino === 'dibujante')
    : tipo === 'fotomontaje'
      ? [6, 8].includes(estado)
      : [2, 7].includes(estado) && (estado !== 7 || s.observacionDestino === 'terreno');
  const rolAutorizado = tipo === 'plano' ? ['jefe', 'dibujante'].includes(rol)
    : tipo === 'fotomontaje' ? ['jefe', 'revisor'].includes(rol)
      : ['jefe', 'terreno'].includes(rol);
  if (!rolAutorizado || !asignado || !enEtapa) return { ok: false, error: 'Tu rol no puede registrar esta evidencia en el estado actual o el sitio no está asignado a ti.' };
  const nombreSeguro = String(nombre || '').trim() || `${tipo}-${id}-v1`;
  const urlSegura = String(extras?.url || '').trim() || `demo://egc/${id}/${tipo}/v1`;
  const notaSegura = String(extras?.nota || '').trim();
  const archivoAnterior = (s.archivos ?? []).find(a => a.tipo === tipo);
  const version = Number(archivoAnterior?.version) > 0 ? Number(archivoAnterior.version) + 1 : 1;
  s.evidencias = { ...(s.evidencias ?? {}), [tipo]: true };
  if (tipo === 'plano' && estado === 7 && s.observacionDestino === 'dibujante') {
    s.correccionPendiente = false;
  }
  s.archivos = [
    ...(s.archivos ?? []).filter(a => a.tipo !== tipo),
    { tipo, nombre: nombreSeguro, url: urlSegura, version, ...(estado === 7 ? { correccion: true } : {}), ...(notaSegura ? { nota: notaSegura } : {}), registradoPor: usuario.nombre },
  ];
  guardar(d);
  if (apiActiva && !customStates(d).length) void fetch(`/api/demo/sites/${encodeURIComponent(id)}/files`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo, nombre: nombreSeguro, url: urlSegura, role: rol, user: usuario.id }) });
  return { ok: true, sitio: s };
};

const estadoNombre = index => ESTADOS[index] ?? 'Estado desconocido';
const pathIntermedio = (d, desde, hacia) => {
  const metaDesde = catalogoPorIndice[desde]; const metaHacia = catalogoPorIndice[hacia];
  if (!metaDesde || !metaHacia) return [];
  const orden = d.ordenEstados;
  const posDesde = orden.indexOf(metaDesde.id); const posHacia = orden.indexOf(metaHacia.id);
  if (posDesde < 0 || posHacia <= posDesde) return [];
  const intermedios = orden.slice(posDesde + 1, posHacia).filter(id => id.startsWith('custom-'));
  return [...intermedios, metaHacia.id];
};
const decorarAccion = (d, sitio, accion) => {
  const path = pathIntermedio(d, accion.desde, accion.hacia);
  if (path.length <= 1) return accion;
  const primerIndice = indicePorId(d, path[0]);
  return { ...accion, desde: sitio.estado, hacia: primerIndice, estadoFinal: accion.hacia, workflowPath: path };
};
const accionBaseSiguiente = sitio => {
  if (sitio.estado === 3 && !['TSS Nuevo', 'Survey'].includes(sitio.tipo)) return { id: 'enviar_revision_directa', etiqueta: 'Enviar a revisión', desde: 3, hacia: 6, roles: ['jefe'] };
  if (sitio.estado === 7) return { id: 'corregir', etiqueta: 'Cerrar corrección', desde: 7, hacia: 6, roles: ['jefe', 'terreno', 'dibujante'] };
  return ACCIONES.find(accion => accion.desde === sitio.estado) ?? null;
};
export const accionSiguiente = sitio => {
  const d = datos();
  const actual = catalogoPorIndice[Number(sitio?.estado)];
  if (!actual) return null;
  if (esPersonalizado(actual)) {
    const path = Array.isArray(sitio.pendingStatePath) ? sitio.pendingStatePath : [];
    if (!path.length) return null;
    const siguienteId = path[0]; const siguienteIndex = indicePorId(d, siguienteId);
    if (siguienteIndex < 0) return null;
    return { id: `avanzar-${actual.id}`, etiqueta: `Avanzar a ${estadoNombre(siguienteIndex)}`, desde: Number(sitio.estado), hacia: siguienteIndex, roles: [actual.responsableRol], personalizada: true, workflowPath: path };
  }
  const base = accionBaseSiguiente(sitio);
  return base ? decorarAccion(d, sitio, base) : null;
};

export const accionesAlternativas = (rol, sitio) => {
  if (!sitio) return [];
  return ACCIONES.filter(accion => accion.desde === Number(sitio.estado) && accion.roles.includes(rol) &&
    ['anular', 'anular_programado', 'visita_fallida', 'visita_fallida_visitado'].includes(accion.id));
};

// Resuelve actor (usuario, id o rol). Si solo llega 'terreno', respeta el equipo activo del selector.
const resolverActorConEquipo = actor => {
  if (actor === 'terreno') {
    return resolverUsuario(obtenerEquipoTerrenoActivo() === 'Equipo B' ? 'terreno-b' : 'terreno-a');
  }
  return resolverUsuario(actor);
};

// actor: el usuario de la sesión, su id o, por compatibilidad, un rol.
export const esPropio = (actor, sitio) => esSitioDe(resolverActorConEquipo(actor), sitio);
const requisitosPorAccion = { informe: ['fotografias', 'croquis', 'informe'], dibujante: ['fotografias', 'croquis', 'informe'], plano: ['dibujante'], enviar_revision: ['fotografias', 'croquis', 'informe', 'dibujante', 'plano'], enviar_revision_directa: ['fotografias', 'croquis', 'informe'], entregar: ['fotografias', 'croquis', 'informe', 'dibujante', 'plano', 'revision', 'fotomontaje'], facturar: ['revision'] };
export const requisitosSitio = sitio => {
  const e = sitio.evidencias ?? {};
  const estado = obtenerEstadoOperativo(sitio) ?? -1;
  const requierePlano = ['TSS Nuevo', 'Survey'].includes(sitio.tipo);
  const requiereFM = sitio.cliente === 'WOM' && sitio.tipo === 'TSS Nuevo';
  return { fotografias: e.fotografias ?? estado >= 3, croquis: e.croquis ?? estado >= 3, informe: e.informe ?? estado >= 3,
    dibujante: requierePlano ? Boolean(sitio.dibujante) : true, plano: requierePlano ? (e.plano ?? estado >= 5) : true,
    fotomontaje: requiereFM ? Boolean(e.fotomontaje) : true, revision: sitio.revision?.resultado === 'aprobado' };
};
export const requisitosFaltantes = (sitio, ids = Object.keys(requisitosSitio(sitio))) => { const c = requisitosSitio(sitio); return REQUISITOS.filter(r => ids.includes(r.id) && !c[r.id]).map(r => r.etiqueta); };
export const motivoBloqueo = (actor, sitio, accion) => {
  const usuario = resolverActorConEquipo(actor);
  const rol = usuario?.rol;
  if (!accion?.roles?.includes(rol)) return 'Tu rol no puede ejecutar esta acción.';
  if (accion.desde !== sitio.estado) return `La acción requiere el estado «${estadoNombre(accion.desde)}».`;
  if (!esSitioDe(usuario, sitio)) return rol === 'terreno' ? `El sitio pertenece a ${sitio.equipo}, no a ${usuario.equipo}.` : 'El sitio no está asignado a ti.';
  if (['facturar', 'facturar_fallida'].includes(accion.id) && !(Number(sitio.montoFacturar) > 0)) return 'Ingresa un monto positivo antes de facturar.';
  if (accion.id === 'corregir' && sitio.observacionDestino === 'dibujante' && sitio.correccionPendiente !== false) return 'Debes subir el PN corregido antes de cerrar la corrección.';
  if (accion.personalizada) return null;
  const faltantes = requisitosFaltantes(sitio, requisitosPorAccion[accion.id] ?? []);
  return faltantes.length ? `Acción bloqueada: falta${faltantes.length > 1 ? 'n' : ''} ${faltantes.join(', ')}.` : null;
};
const quienEjecuta = usuario => usuario.rol === 'jefe' ? 'Jefe' : usuario.nombre;
const verboHistorial = (accion, usuario, sitio) => ({ programar: `Jefe programó la visita para ${sitio.visitaProgramada ?? 'sin fecha'} · ${sitio.equipo}`, visita: `${quienEjecuta(usuario)} registró la visita`, informe: `${quienEjecuta(usuario)} completó las evidencias`, dibujante: `Jefe asignó a ${sitio.dibujante}`, plano: `${quienEjecuta(usuario)} enlazó PN`, enviar_revision: 'Jefe envió el expediente a revisión', enviar_revision_directa: 'Jefe envió el expediente a revisión', observar: 'Revisor registró correcciones', aprobar: 'Revisor aprobó internamente', entregar: 'Revisor registró la entrega', observacion_cliente: 'Revisor registró observaciones del cliente', aprobar_cliente: 'Revisor registró la aprobación del cliente', derivar_observacion_cliente: 'Revisor derivó las observaciones del cliente', facturar: 'Jefe registró Facturado', anular: 'Jefe anuló el sitio', anular_programado: 'Jefe anuló el sitio', visita_fallida: `${quienEjecuta(usuario)} registró visita fallida`, visita_fallida_visitado: `${quienEjecuta(usuario)} registró visita fallida`, facturar_fallida: 'Jefe facturó la visita fallida', corregir: 'Se cerró la corrección y volvió a revisión' }[accion.id]);
const responsableTras = (estado, sitio) => ['Jefe de área', sitio.equipo, sitio.equipo, sitio.tipo === 'LVES' || sitio.tipo === 'Drone' ? 'Revisor' : (sitio.dibujante ?? 'Jefe de área'), sitio.dibujante ?? ACTORES.dibujante, 'Jefe de área', 'Revisor', sitio.observacionDestino === 'dibujante' ? (sitio.dibujante ?? ACTORES.dibujante) : sitio.equipo, 'Jefe de área', 'Revisor', 'Revisor', 'Jefe de área', 'Jefe de área', 'Jefe de área', sitio.equipo][estado];
const registrarEstadoActual = (sitio, texto) => sitio.historial.push({ fecha: hoy(), texto, estado: sitio.estado });
const fijarEstadoDestino = (d, sitio, target, remainingPath = []) => {
  const targetIndex = indicePorId(d, target);
  if (targetIndex < 0) return false;
  sitio.estado = targetIndex;
  const meta = catalogoPorIndice[targetIndex];
  if (esPersonalizado(meta)) {
    sitio.pendingStatePath = remainingPath;
    sitio.estadoBase = Number.isInteger(sitio.estadoBase) ? sitio.estadoBase : Number(sitio.pendingStateBase);
    sitio.responsable = ROLES_ESTADO[meta.responsableRol];
  } else {
    delete sitio.pendingStatePath;
    delete sitio.pendingStateBase;
    delete sitio.estadoBase;
    sitio.responsable = responsableTras(targetIndex, sitio);
  }
  return true;
};

export const aplicarAccion = (id, accionId, actor, detalles = {}) => {
  const usuario = resolverActorConEquipo(actor);
  if (!usuario) return { ok: false, error: 'Usuario de la sesión no reconocido.' };
  const rol = usuario.rol;
  const d = datos(); const sitio = d.sitios.find(s => s.id === id);
  if (!sitio) return { ok: false, error: 'Sitio o acción inexistente.' };
  const actual = catalogoPorIndice[Number(sitio.estado)];
  const esAvancePersonalizado = esPersonalizado(actual) && accionId === `avanzar-${actual.id}`;
  let accion;
  if (esAvancePersonalizado) accion = accionSiguiente(sitio);
  else {
    const base = ACCIONES.find(item => item.id === accionId);
    accion = base ? decorarAccion(d, sitio, base) : null;
  }
  if (!accion) return { ok: false, error: 'Sitio o acción inexistente.' };
  const requiereMonto = ['facturar', 'facturar_fallida'].includes(accion.id);
  const sitioValidacion = requiereMonto ? { ...sitio, montoFacturar: detalles.montoFacturar } : sitio;
  const error = motivoBloqueo(usuario, sitioValidacion, accion);
  if (error) return { ok: false, error };

  if (esAvancePersonalizado) {
    const path = [...(sitio.pendingStatePath ?? [])];
    const destino = path.shift();
    if (!destino || !fijarEstadoDestino(d, sitio, destino, path)) return { ok: false, error: 'No se pudo resolver la siguiente etapa del flujo.' };
    if (sitio.estadoBase === undefined && path.length) sitio.pendingStateBase = sitio.estadoBase;
    registrarEstadoActual(sitio, `${ROLES_ESTADO[rol]} avanzó el estado personalizado`);
    guardar(d);
    return { ok: true, sitio, desde: estadoNombre(accion.desde), hacia: estadoNombre(accion.hacia), remote: false };
  }

  const motivo = String(detalles.motivo ?? '').trim();
  const comentario = String(detalles.comentario ?? '').trim();
  if (['visita_fallida', 'visita_fallida_visitado'].includes(accion.id) && !motivo) return { ok: false, error: 'La visita fallida requiere un motivo.' };
  if (['anular', 'anular_programado'].includes(accion.id) && !motivo) return { ok: false, error: 'La anulación requiere un motivo.' };
  if (accion.id === 'observacion_cliente' && (!comentario || comentario.length > 200)) return { ok: false, error: 'La observación del cliente requiere un comentario de hasta 200 caracteres.' };
  if (accion.id === 'derivar_observacion_cliente') {
    if (!['terreno', 'dibujante'].includes(detalles.destino)) return { ok: false, error: 'Selecciona un responsable para la corrección.' };
    if (detalles.destino === 'dibujante' && (!['TSS Nuevo', 'Survey'].includes(sitio.tipo) || !sitio.dibujante)) return { ok: false, error: 'Este sitio no tiene un dibujante asignado para recibir la corrección.' };
  }
  // Programar: si llegan fecha o equipo se validan; sin ellos se conservan los de la asignación.
  const programacion = accion.id === 'programar' && (detalles.fechaProgramada !== undefined || detalles.equipo !== undefined)
    ? { fecha: detalles.fechaProgramada ?? sitio.visitaProgramada, equipo: detalles.equipo || sitio.equipo } : null;
  if (programacion) { const errorProgramacion = validarProgramacion(programacion); if (errorProgramacion) return { ok: false, error: errorProgramacion }; }
  // La fecha real de la visita define el plazo; por defecto es hoy y no puede ser futura.
  const fechaVisita = accion.id === 'visita' ? (detalles.fechaVisita || todayIso()) : null;
  if (accion.id === 'visita' && !isIsoDate(fechaVisita)) return { ok: false, error: 'La fecha de la visita debe tener formato AAAA-MM-DD.' };
  if (accion.id === 'visita' && fechaVisita > todayIso()) return { ok: false, error: 'La fecha de la visita no puede ser futura.' };
  if (accion.id === 'dibujante' && !DIBUJANTES.includes(detalles.dibujante)) return { ok: false, error: 'Selecciona el dibujante que recibirá el sitio.' };
  if (requiereMonto) sitio.montoFacturar = Number(detalles.montoFacturar);
  if (accion.id === 'dibujante') sitio.dibujante = detalles.dibujante;
  if (accion.id === 'visita') sitio.visitaRealizada = fechaVisita;
  if (programacion) { sitio.visitaProgramada = programacion.fecha; sitio.equipo = programacion.equipo; }
  if (accion.id === 'plano') sitio.evidencias = { ...(sitio.evidencias ?? {}), plano: true };
  if (accion.id === 'observar') sitio.observacionDestino = sitio.observacionDestino || 'terreno';
  if (accion.id === 'observacion_cliente') sitio.observacion = comentario;
  if (accion.id === 'aprobar_cliente') delete sitio.observacion;
  if (accion.id === 'derivar_observacion_cliente') {
    sitio.observacionDestino = detalles.destino;
    if (detalles.destino === 'dibujante') sitio.correccionPendiente = true;
  }
  if (accion.id === 'corregir') { delete sitio.observacion; delete sitio.observacionDestino; delete sitio.correccionPendiente; sitio.revision = null; }
  if (['visita_fallida', 'visita_fallida_visitado'].includes(accion.id)) {
    sitio.motivoVisitaFallida = motivo;
    sitio.visitaFallidaRegistradaEn = Number.isFinite(Number(detalles.ahora)) ? Number(detalles.ahora) : Date.now();
    sitio.estadoPrevioFallida = accion.desde;
  }
  if (['anular', 'anular_programado'].includes(accion.id)) sitio.motivoAnulacion = motivo;
  if (accion.id === 'entregar') {
    const canal = detalles.canalEntrega === 'correo' ? 'correo' : 'plataforma';
    sitio.entregaNumero = (Number(sitio.entregaNumero) || 0) + 1;
    sitio.canalEntrega = canal;
  }
  if (accion.id === 'visita' && detalles.validacionRf) {
    const rf = detalles.validacionRf;
    sitio.validacionRf = {
      factibilidad: String(rf.factibilidad || '').trim(),
      tecnologia: String(rf.tecnologia || '').trim(),
      orientacion: String(rf.orientacion || '').trim(),
      ...(String(rf.observacion || '').trim() ? { observacion: String(rf.observacion).trim() } : {}),
      fecha: hoy(),
    };
  }
  if (requiereMonto) {
    sitio.facturacion = {
      monto: sitio.montoFacturar,
      moneda: 'CLP',
      tipo: accion.id === 'facturar_fallida' ? 'visita_fallida' : 'normal',
    };
    delete sitio.visitaFallidaRegistradaEn;
    delete sitio.estadoPrevioFallida;
  }

  const destinoBase = Number.isInteger(accion.estadoFinal) ? accion.estadoFinal : accion.hacia;
  const path = accion.workflowPath;
  if (path?.length > 1) {
    const first = path[0]; const rest = path.slice(1);
    sitio.pendingStatePath = rest;
    sitio.pendingStateBase = destinoBase;
    sitio.estadoBase = destinoBase;
    sitio.estado = indicePorId(d, first);
    const meta = catalogoPorIndice[sitio.estado];
    sitio.responsable = ROLES_ESTADO[meta.responsableRol];
  } else {
    sitio.estado = accion.hacia;
    delete sitio.pendingStatePath;
    delete sitio.pendingStateBase;
    delete sitio.estadoBase;
    sitio.responsable = responsableTras(sitio.estado, sitio);
  }
  if (accion.id === 'informe') { delete sitio.observacion; sitio.revision = null; }
  const textoEvento = accion.id === 'visita' && sitio.validacionRf
    ? `${verboHistorial(accion, usuario, sitio)} · RF ${sitio.validacionRf.factibilidad} (${sitio.validacionRf.tecnologia})`
    : accion.id === 'entregar'
      ? `${verboHistorial(accion, usuario, sitio)} #${sitio.entregaNumero} por ${sitio.canalEntrega === 'correo' ? 'correo' : 'plataforma'}`
      : verboHistorial(accion, usuario, sitio);
  registrarEstadoActual(sitio, textoEvento);
  guardar(d);
  const soloLocal = Boolean(path?.length > 1 || customStates(d).length);
  if (apiActiva && !soloLocal) void persistirAccion(id, accionId, usuario, detalles);
  return { ok: true, sitio, desde: estadoNombre(accion.desde), hacia: estadoNombre(sitio.estado), remote: apiActiva && !soloLocal };
};

const aplicarResultadoRevision = (d, sitio, destino, texto, responsable) => {
  const path = pathIntermedio(d, sitio.estado, destino);
  if (path.length > 1) {
    const first = path[0]; const firstIndex = indicePorId(d, first);
    sitio.estadoBase = destino;
    sitio.pendingStateBase = destino;
    sitio.pendingStatePath = path.slice(1);
    sitio.estado = firstIndex;
    sitio.responsable = ROLES_ESTADO[catalogoPorIndice[firstIndex].responsableRol];
  } else {
    sitio.estado = destino;
    delete sitio.estadoBase;
    delete sitio.pendingStateBase;
    delete sitio.pendingStatePath;
    sitio.responsable = responsable;
  }
  sitio.historial.push({ fecha: hoy(), texto, estado: sitio.estado });
  guardar(d);
};
export const revisarInforme = (id, resultado, comentario = '', destino = 'terreno') => {
  const comentarioSeguro = String(comentario).trim();
  if (comentarioSeguro.length > 200) return { ok: false, error: 'El comentario no puede superar los 200 caracteres.' };
  if (resultado === 'observar' && !comentarioSeguro) return { ok: false, error: 'La observación requiere un comentario.' };
  if (resultado === 'observar' && !['terreno', 'dibujante'].includes(destino)) return { ok: false, error: 'Selecciona un responsable con bandeja de corrección.' };
  const d = datos(); const sitio = d.sitios.find(s => s.id === id);
  if (!sitio) return { ok: false, error: 'Sitio inexistente.' };
  if (sitio.estado !== 6) return { ok: false, error: `Solo se revisa un plano en «${ESTADOS[6]}»; el sitio está en «${estadoNombre(sitio.estado)}».` };
  if (resultado === 'observar' && destino === 'dibujante' && (!['TSS Nuevo', 'Survey'].includes(sitio.tipo) || !sitio.dibujante)) return { ok: false, error: 'Este sitio no tiene un dibujante asignado para recibir la corrección.' };
  const ids = ['fotografias', 'croquis', 'informe', ...(sitio.tipo === 'TSS Nuevo' || sitio.tipo === 'Survey' ? ['plano'] : [])];
  const faltantes = requisitosFaltantes(sitio, ids);
  if (faltantes.length) return { ok: false, error: `No se puede revisar: falta${faltantes.length > 1 ? 'n' : ''} ${faltantes.join(', ')}.` };
  if (sitio.revision?.resultado === 'aprobado') return { ok: false, error: `El informe ya fue aprobado el ${sitio.revision.fecha}.` };
  if (resultado === 'aprobar') {
    sitio.rondaRevision = (Number(sitio.rondaRevision) || 0) + 1;
    sitio.revision = { resultado: 'aprobado', fecha: hoy(), ronda: sitio.rondaRevision };
    aplicarResultadoRevision(d, sitio, 8, `Revisor aprobó internamente (ronda #${sitio.rondaRevision})`, 'Jefe de área');
    return { ok: true, sitio, desde: ESTADOS[6], hacia: estadoNombre(sitio.estado) };
  }
  sitio.rondaRevision = (Number(sitio.rondaRevision) || 0) + 1;
  sitio.revision = { resultado: 'observado', fecha: hoy(), ronda: sitio.rondaRevision };
  sitio.observacion = comentarioSeguro;
  sitio.observacionDestino = destino;
  sitio.correccionPendiente = destino === 'dibujante';
  const responsable = sitio.observacionDestino === 'dibujante' ? (sitio.dibujante ?? ACTORES.dibujante) : sitio.observacionDestino === 'revisor' ? 'Revisor' : sitio.equipo;
  aplicarResultadoRevision(d, sitio, 7, `Revisor registró correcciones (ronda #${sitio.rondaRevision})`, responsable);
  return { ok: true, sitio, desde: ESTADOS[6], hacia: estadoNombre(sitio.estado) };
};

export const crearEstadoPersonalizado = (entrada, rol = 'jefe') => {
  if (rol !== 'jefe') return { ok: false, error: 'Solo el Jefe de área puede crear estados.' };
  const d = datos();
  const nombre = String(entrada?.nombre ?? '').trim();
  const fase = String(entrada?.fase ?? '');
  const despuesDeEntrada = String(entrada?.despuesDe ?? '').trim();
  const despuesDe = Number(despuesDeEntrada);
  const responsableRol = String(entrada?.responsableRol ?? '');
  const subtitulo = String(entrada?.subtitulo ?? '').trim();
  if (!nombre) return { ok: false, error: 'Escribe el nombre del estado.' };
  if (nombre.length > 64) return { ok: false, error: 'El nombre no puede superar los 64 caracteres.' };
  if (listarEstados().some(estado => estado.nombre.trim().toLocaleLowerCase('es') === nombre.toLocaleLowerCase('es'))) return { ok: false, error: 'Ya existe un estado con ese nombre.' };
  if (!FASES_ESTADO.some(item => item.id === fase)) return { ok: false, error: 'Selecciona una fase válida.' };
  if (!despuesDeEntrada || !Number.isInteger(despuesDe) || !catalogoPorIndice[despuesDe]) return { ok: false, error: 'Selecciona un estado válido para definir la posición.' };
  if (catalogoPorIndice[despuesDe].id === 'base-14') return { ok: false, error: 'Visita fallida es una etapa terminal; no se puede insertar una etapa después.' };
  if (!Object.hasOwn(ROLES_ESTADO, responsableRol)) return { ok: false, error: 'Selecciona un rol responsable válido.' };
  if (subtitulo.length > 120) return { ok: false, error: 'La descripción no puede superar los 120 caracteres.' };
  const id = `custom-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`}`;
  const nuevo = { id, nombre, fase, subtitulo, responsableRol, personalizado: true };
  const order = [...d.ordenEstados];
  const afterId = catalogoPorIndice[despuesDe].id;
  order.splice(order.indexOf(afterId) + 1, 0, id);
  d.estados = [...ESTADOS_BASE, ...customStates(d), nuevo];
  d.ordenEstados = order;
  guardar(d);
  const estado = listarEstados().find(item => item.id === id);
  return { ok: true, estado };
};

export const editarEstadoPersonalizado = (id, cambios, rol = 'jefe') => {
  if (rol !== 'jefe') return { ok: false, error: 'Solo el Jefe de área puede editar estados.' };
  const d = datos();
  const idx = d.estados.findIndex(item => item.id === id);
  if (idx < 0) return { ok: false, error: 'El estado indicado no existe.' };
  const personalizado = esPersonalizado(d.estados[idx]);

  const nombre = String(cambios?.nombre ?? d.estados[idx].nombre).trim();
  const fase = String(cambios?.fase ?? d.estados[idx].fase);
  const responsableRol = personalizado
    ? String(cambios?.responsableRol ?? d.estados[idx].responsableRol)
    : d.estados[idx].responsableRol;
  const subtitulo = String(cambios?.subtitulo ?? d.estados[idx].subtitulo ?? '').trim();

  if (!nombre) return { ok: false, error: 'Escribe el nombre del estado.' };
  if (nombre.length > 64) return { ok: false, error: 'El nombre no puede superar los 64 caracteres.' };
  if (listarEstados().some(estado => estado.id !== id && estado.nombre.trim().toLocaleLowerCase('es') === nombre.toLocaleLowerCase('es'))) {
    return { ok: false, error: 'Ya existe otro estado con ese nombre.' };
  }
  if (!FASES_ESTADO.some(item => item.id === fase)) return { ok: false, error: 'Selecciona una fase válida.' };
  if (personalizado && !Object.hasOwn(ROLES_ESTADO, responsableRol)) return { ok: false, error: 'Selecciona un rol responsable válido.' };
  if (subtitulo.length > 120) return { ok: false, error: 'La descripción no puede superar los 120 caracteres.' };

  let order = [...d.ordenEstados];
  if (personalizado && cambios?.despuesDe !== undefined && String(cambios.despuesDe).trim() !== '') {
    const entradaDespues = String(cambios.despuesDe).trim();
    const destino = d.estados.find(e => e.id === entradaDespues) ?? (Number.isInteger(Number(entradaDespues)) ? catalogoPorIndice[Number(entradaDespues)] : null);
    if (!destino || destino.id === id) return { ok: false, error: 'Selecciona una etapa válida para definir la posición.' };
    if (destino.id === 'base-14') return { ok: false, error: 'Visita fallida es una etapa terminal; no se puede ubicar una etapa después.' };
    order = order.filter(item => item !== id);
    const pos = order.indexOf(destino.id);
    order.splice(pos >= 0 ? pos + 1 : order.length, 0, id);
  }

  d.estados[idx] = personalizado
    ? { ...d.estados[idx], nombre, fase, responsableRol, subtitulo, personalizado: true }
    : { ...d.estados[idx], nombre, fase, subtitulo };
  d.ordenEstados = order;
  if (personalizado) {
    d.sitios.forEach(sitio => {
      if (Number(sitio.estado) === idx) {
        sitio.responsable = ROLES_ESTADO[responsableRol];
      }
    });
  }
  guardar(d);
  const estado = listarEstados().find(item => item.id === id);
  return { ok: true, estado };
};

export const eliminarEstadoPersonalizado = (id, rol = 'jefe') => {
  if (rol !== 'jefe') return { ok: false, error: 'Solo el Jefe de área puede eliminar estados.' };
  const d = datos();
  const removedIndex = d.estados.findIndex(item => item.id === id);
  if (removedIndex < 0) return { ok: false, error: 'El estado indicado no existe.' };
  if (!esPersonalizado(d.estados[removedIndex])) return { ok: false, error: 'Los 15 estados canónicos del flujo no se pueden eliminar.' };

  const eliminado = { id, nombre: d.estados[removedIndex].nombre };
  const sitiosReubicados = [];

  d.sitios.forEach(sitio => {
    if (Array.isArray(sitio.pendingStatePath)) {
      sitio.pendingStatePath = sitio.pendingStatePath.filter(stepId => stepId !== id);
    }
    const estadoActual = Number(sitio.estado);
    if (estadoActual === removedIndex) {
      const destinoBase = Number.isInteger(sitio.estadoBase) && sitio.estadoBase >= 0 && sitio.estadoBase < ESTADOS_BASE.length
        ? sitio.estadoBase
        : 0;
      sitio.estado = destinoBase;
      delete sitio.estadoBase;
      delete sitio.pendingStateBase;
      delete sitio.pendingStatePath;
      sitio.responsable = responsableTras(destinoBase, sitio);
      sitio.atraso = calcularAtrasoSitio(sitio);
      if (Array.isArray(sitio.historial)) {
        sitio.historial.push({
          fecha: hoy(),
          texto: `Jefe eliminó la etapa «${eliminado.nombre}» y reubicó el sitio en «${ESTADOS_BASE[destinoBase].nombre}»`,
          estado: destinoBase,
        });
      }
      sitiosReubicados.push(sitio.id);
    } else if (estadoActual > removedIndex) {
      sitio.estado = estadoActual - 1;
    }

    if (Array.isArray(sitio.historial)) {
      sitio.historial.forEach(item => {
        const idxHist = Number(item.estado);
        if (idxHist === removedIndex) {
          item.estado = Number.isInteger(sitio.estadoBase)
            ? sitio.estadoBase
            : Math.min(Number(sitio.estado), ESTADOS_BASE.length - 1);
        } else if (idxHist > removedIndex) {
          item.estado = idxHist - 1;
        }
      });
    }
  });

  d.estados.splice(removedIndex, 1);
  d.ordenEstados = d.ordenEstados.filter(item => item !== id);
  guardar(d);
  return { ok: true, eliminado, sitiosReubicados };
};

export const revertirVisitaFallida = (id, actor, { motivo = '', ahora = Date.now() } = {}) => {
  const usuario = resolverActorConEquipo(actor);
  if (!usuario) return { ok: false, error: 'Usuario de la sesión no reconocido.' };
  const rol = usuario.rol;
  const d = datos();
  const sitio = d.sitios.find(item => item.id === id);
  if (!sitio) return { ok: false, error: 'Sitio inexistente.' };
  if (Number(sitio.estado) !== 14) return { ok: false, error: 'Solo se puede revertir un sitio que esté en estado «Visita fallida».' };
  if (!['terreno', 'jefe'].includes(rol)) return { ok: false, error: 'Tu rol no puede revertir una visita fallida.' };
  if (!esPropio(usuario, sitio)) return { ok: false, error: `El sitio pertenece a ${sitio.equipo}, no a tu equipo.` };
  if (tiempoRestanteReversionFallida(sitio, ahora) <= 0) {
    return { ok: false, error: 'El plazo hábil de 60 minutos para revertir la visita fallida ya expiró.' };
  }
  const estadoDestino = [1, 2].includes(Number(sitio.estadoPrevioFallida)) ? Number(sitio.estadoPrevioFallida) : 1;
  const desdeNombre = estadoNombre(sitio.estado);
  const motivoLimpio = String(motivo ?? '').trim();
  sitio.estado = estadoDestino;
  sitio.responsable = sitio.equipo;
  delete sitio.motivoVisitaFallida;
  delete sitio.visitaFallidaRegistradaEn;
  delete sitio.estadoPrevioFallida;
  registrarEstadoActual(
    sitio,
    `${quienEjecuta(usuario)} revirtió la visita fallida dentro del plazo de 1 hora${motivoLimpio ? ` (${motivoLimpio})` : ''}`,
  );
  guardar(d);
  return { ok: true, sitio, desde: desdeNombre, hacia: estadoNombre(sitio.estado), remote: false };
};

export const contarPorEstado = () => {
  const conteo = Array(ESTADOS.length).fill(0);
  listarSitios().forEach(sitio => { const estado = Number(sitio.estado); if (Number.isInteger(estado) && estado >= 0 && estado < conteo.length) conteo[estado]++; });
  return conteo;
};
