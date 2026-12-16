import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ACCIONES, ESTADOS, ESTADOS_BASE, listarEstados, listarSitios, contarPorEstado,
  crearEstadoPersonalizado,
  editarEstadoPersonalizado,
  eliminarEstadoPersonalizado, accionSiguiente, accionesAlternativas, motivoBloqueo, aplicarAccion,
  registrarEvidencia, revisarInforme, reiniciarDemo, hidratarDesdeApi,
  buscarExistente, registrarSitio, calcularAtrasoSitio,
  coordenadasPorComuna, resolverCoordenadas,
  esPropio, obtenerEquipoTerrenoActivo, fijarEquipoTerrenoActivo,
  puedeRevertirVisitaFallida, revertirVisitaFallida, tiempoRestanteReversionFallida,
  VENTANA_REVERSION_FALLIDA_MS, esVisitaFallida,
} from './store.js';

const storage = new Map();
const local = {
  getItem: key => storage.has(key) ? storage.get(key) : null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.delete(key),
};

beforeEach(() => {
  storage.clear();
  vi.stubGlobal('localStorage', local);
  reiniciarDemo();
});
afterEach(() => vi.unstubAllGlobals());

describe('estados operativos configurables', () => {
  it('mantiene los 15 estados canónicos y rechaza entradas inválidas o duplicadas', () => {
    expect(ESTADOS_BASE).toHaveLength(15);
    expect(ESTADOS).toEqual(ESTADOS_BASE.map(estado => estado.nombre));
    expect(crearEstadoPersonalizado({ nombre: '  ', fase: 'terreno', despuesDe: 0, responsableRol: 'jefe' }, 'jefe')).toMatchObject({ ok: false });
    expect(crearEstadoPersonalizado({ nombre: 'Control HSE', fase: 'otra', despuesDe: 0, responsableRol: 'jefe' }, 'jefe')).toMatchObject({ ok: false });
    expect(crearEstadoPersonalizado({ nombre: 'Control HSE', fase: 'terreno', despuesDe: 0, responsableRol: 'externo' }, 'jefe')).toMatchObject({ ok: false });
    expect(crearEstadoPersonalizado({ nombre: 'Control HSE', fase: 'terreno', despuesDe: '', responsableRol: 'jefe' }, 'jefe')).toMatchObject({ ok: false });
    expect(crearEstadoPersonalizado({ nombre: 'Control HSE', fase: 'terreno', despuesDe: 14, responsableRol: 'jefe' }, 'jefe')).toMatchObject({ ok: false, error: expect.stringContaining('terminal') });
    expect(crearEstadoPersonalizado({ nombre: 'Asignado', fase: 'terreno', despuesDe: 0, responsableRol: 'jefe' }, 'jefe')).toMatchObject({ ok: false });
    expect(crearEstadoPersonalizado({ nombre: 'Control HSE', fase: 'terreno', despuesDe: 0, responsableRol: 'jefe' }, 'revisor')).toMatchObject({ ok: false });
  });

  it('inserta después de una etapa, calcula el orden y persiste catálogo junto con sitios', () => {
    const result = crearEstadoPersonalizado({
      nombre: 'Validación HSE', fase: 'terreno', despuesDe: 2,
      responsableRol: 'terreno', subtitulo: 'Chequeo de seguridad previo a producción',
    }, 'jefe');

    expect(result.ok).toBe(true);
    expect(result.estado).toMatchObject({ nombre: 'Validación HSE', fase: 'terreno', responsableRol: 'terreno', index: 15, posicion: 4 });
    expect(listarEstados().map(estado => estado.nombre).slice(0, 5)).toEqual([
      'Asignado', 'Visita programada', 'Visitado', 'Validación HSE', 'Evidencias completas',
    ]);
    expect(listarEstados().find(estado => estado.nombre === 'Evidencias completas')).toMatchObject({ index: 3, posicion: 5 });
    expect(contarPorEstado()).toHaveLength(16);

    const saved = JSON.parse(local.getItem('egc-demo-v3'));
    expect(saved.sitios).toHaveLength(5);
    expect(saved.estados).toHaveLength(16);
    expect(saved.estados.at(-1)).toMatchObject({ nombre: 'Validación HSE', responsableRol: 'terreno' });
    expect(saved.ordenEstados[3]).toBe(result.estado.id);
  });

  it('intercala el estado en el avance y exige el rol responsable para salir', () => {
    const created = crearEstadoPersonalizado({
      nombre: 'Control HSE', fase: 'planificacion', despuesDe: 0,
      responsableRol: 'terreno', subtitulo: '',
    }, 'jefe');
    const site = listarSitios().find(item => item.id === '0420');
    const next = accionSiguiente(site);

    expect(next.id).toBe('programar');
    expect(next.workflowPath).toEqual([created.estado.id, 'base-1']);
    expect(next.hacia).toBe(created.estado.index);
    expect(motivoBloqueo('jefe', site, next)).toBeNull();
    expect(aplicarAccion(site.id, next.id, 'jefe').sitio.estado).toBe(created.estado.index);

    const siteEnEstadoPersonalizado = listarSitios().find(item => item.id === site.id);
    const customNext = accionSiguiente(siteEnEstadoPersonalizado);
    expect(customNext.personalizada).toBe(true);
    expect(customNext.roles).toEqual(['terreno']);
    expect(motivoBloqueo('jefe', siteEnEstadoPersonalizado, customNext)).toContain('no puede');
    expect(aplicarAccion(site.id, customNext.id, 'jefe')).toMatchObject({ ok: false });
    const advanced = aplicarAccion(site.id, customNext.id, 'terreno');
    expect(advanced.ok).toBe(true);
    expect(advanced.sitio.estado).toBe(1);
    expect(advanced.sitio.pendingStatePath).toBeUndefined();
    expect(advanced.sitio.historial.at(-1).estado).toBe(1);
  });

  it('restaura la semilla y los 15 estados originales al reiniciar', () => {
    crearEstadoPersonalizado({ nombre: 'Etapa auxiliar', fase: 'cierre', despuesDe: 11, responsableRol: 'jefe' }, 'jefe');
    expect(listarEstados()).toHaveLength(16);
    reiniciarDemo();
    expect(listarEstados()).toHaveLength(15);
    expect(listarEstados().map(estado => estado.nombre)).toEqual(ESTADOS_BASE.map(estado => estado.nombre));
    expect(listarSitios()).toHaveLength(5);
    expect(local.getItem('egc-demo-v3')).toBeNull();
  });

  it('migra datos guardados con Contratista a Equipo A y terreno sin perder historial', () => {
    const sitios = listarSitios().map(sitio => ({ ...sitio, historial: sitio.historial.map(item => ({ ...item })) }));
    const pampa = sitios.find(sitio => sitio.id === '0377');
    pampa.equipo = 'Contratista 1';
    pampa.responsable = 'Contratista 1';
    pampa.historial[2].texto = 'Contratista 1 registró la visita';
    const estados = [...ESTADOS_BASE, { id: 'custom-legacy', nombre: 'Control antiguo', fase: 'terreno', responsableRol: 'contratista', personalizado: true }];
    local.setItem('egc-demo-v3', JSON.stringify({ sitios, estados, ordenEstados: estados.map(estado => estado.id) }));

    expect(listarSitios().find(sitio => sitio.id === '0377')).toMatchObject({
      equipo: 'Equipo A', responsable: 'Equipo A', historial: expect.arrayContaining([expect.objectContaining({ texto: 'Equipo A registró la visita' })]),
    });
    const saved = JSON.parse(local.getItem('egc-demo-v3'));
    expect(saved.estados.find(estado => estado.id === 'custom-legacy').responsableRol).toBe('terreno');
    expect(JSON.stringify(saved)).not.toContain('Contratista 1');
  });

  it('permite a Equipo A completar las evidencias de Pampa Alta y avanzar el flujo', () => {
    expect(listarSitios().find(sitio => sitio.id === '0377')).toMatchObject({ equipo: 'Equipo A', responsable: 'Equipo A', estado: 2 });
    for (const tipo of ['fotografias', 'croquis', 'informe']) {
      expect(registrarEvidencia('0377', tipo, `${tipo}-0377`, 'terreno')).toMatchObject({ ok: true });
    }
    expect(aplicarAccion('0377', 'informe', 'terreno')).toMatchObject({ ok: true, sitio: { estado: 3, equipo: 'Equipo A' } });
  });

  it('preserva los avances locales de un flujo personalizado al recibir una snapshot API antigua', async () => {
    const created = crearEstadoPersonalizado({ nombre: 'Control HSE', fase: 'terreno', despuesDe: 0, responsableRol: 'terreno' }, 'jefe');
    const site = listarSitios().find(item => item.id === '0420');
    aplicarAccion(site.id, 'programar', 'jefe');
    const snapshotAntigua = listarSitios().map(item => ({ ...item, estado: 0, pendingStatePath: undefined }));
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ ok: true, sitios: snapshotAntigua }) })));

    await hidratarDesdeApi();

    expect(listarSitios().find(item => item.id === site.id)).toMatchObject({ estado: created.estado.index, pendingStatePath: ['base-1'] });
  });

  it('restaura los 15 estados originales después del reinicio aunque exista una API demo', async () => {
    crearEstadoPersonalizado({ nombre: 'Control HSE', fase: 'terreno', despuesDe: 0, responsableRol: 'terreno' }, 'jefe');
    const sitiosApi = listarSitios();
    reiniciarDemo();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ ok: true, sitios: sitiosApi }) })));

    await hidratarDesdeApi();

    expect(listarEstados()).toHaveLength(15);
    expect(listarEstados().map(estado => estado.nombre)).toEqual(ESTADOS_BASE.map(estado => estado.nombre));
  });

  it('no deja que la geodata estática sobrescriba el progreso local al navegar entre páginas', async () => {
    const created = crearEstadoPersonalizado({ nombre: 'Control HSE', fase: 'terreno', despuesDe: 0, responsableRol: 'terreno' }, 'jefe');
    const site = listarSitios().find(item => item.id === '0420');
    aplicarAccion(site.id, 'programar', 'jefe');
    const geodataAntigua = listarSitios().map(item => ({ ...item, estado: 0, latitud: 10 }));
    vi.stubGlobal('fetch', vi.fn(async url => String(url).endsWith('/api/demo/snapshot')
      ? { ok: false, json: async () => ({ ok: false }) }
      : { ok: true, json: async () => geodataAntigua }));

    await hidratarDesdeApi();

    expect(listarSitios().find(item => item.id === site.id)).toMatchObject({ estado: created.estado.index, pendingStatePath: ['base-1'], latitud: -33.5319 });
  });

  it('cierra el ciclo normal desde el dictamen hasta Facturado con monto explícito', () => {
    const internal = revisarInforme('0388', 'aprobar');
    expect(internal).toMatchObject({ ok: true, sitio: { estado: 8 } });
    expect(aplicarAccion('0388', 'entregar', 'revisor')).toMatchObject({ ok: true, sitio: { estado: 9 } });
    expect(aplicarAccion('0388', 'aprobar_cliente', 'revisor')).toMatchObject({ ok: true, sitio: { estado: 11, responsable: 'Jefe de área' } });
    expect(aplicarAccion('0388', 'facturar', 'jefe', { montoFacturar: 150000 })).toMatchObject({ ok: true, sitio: { estado: 12, facturacion: { monto: 150000, moneda: 'CLP' } } });
    expect(accionSiguiente(listarSitios().find(sitio => sitio.id === '0388'))).toBeNull();
  });

  it('permite devolver una observación del cliente a corrección y reiniciar el dictamen', () => {
    revisarInforme('0388', 'aprobar');
    aplicarAccion('0388', 'entregar', 'revisor');
    expect(aplicarAccion('0388', 'observacion_cliente', 'revisor', { comentario: 'Actualizar la orientación del plano.' })).toMatchObject({ ok: true, sitio: { estado: 10, responsable: 'Revisor' } });
    expect(aplicarAccion('0388', 'derivar_observacion_cliente', 'revisor', { destino: 'dibujante' })).toMatchObject({ ok: true, sitio: { estado: 7, responsable: 'Dibujante 2', observacionDestino: 'dibujante', correccionPendiente: true } });
    expect(aplicarAccion('0388', 'corregir', 'dibujante')).toMatchObject({ ok: false, error: expect.stringContaining('subir el PN corregido') });
    const carga = registrarEvidencia('0388', 'plano', 'PN-0388-v2.pdf', 'dibujante', { url: 'demo://egc/0388/plano/v2', nota: 'Corrección aplicada según observación del Revisor.' });
    expect(carga).toMatchObject({ ok: true, sitio: { estado: 7, correccionPendiente: false } });
    expect(carga.sitio.archivos.find(a => a.tipo === 'plano')).toMatchObject({ version: 2, correccion: true, nombre: 'PN-0388-v2.pdf' });
    expect(aplicarAccion('0388', 'corregir', 'dibujante')).toMatchObject({ ok: true, sitio: { estado: 6, revision: null } });
    expect(revisarInforme('0388', 'aprobar')).toMatchObject({ ok: true, sitio: { estado: 8 } });
    aplicarAccion('0388', 'entregar', 'revisor');
    aplicarAccion('0388', 'aprobar_cliente', 'revisor');
    expect(aplicarAccion('0388', 'facturar', 'jefe', { montoFacturar: 150000 })).toMatchObject({ ok: true, sitio: { estado: 12 } });
  });

  it('permite cerrar visita fallida y anulación sin dejar acciones posteriores', () => {
    const terreno = listarSitios().find(sitio => sitio.id === '0412');
    aplicarAccion(terreno.id, 'visita', 'terreno');
    expect(aplicarAccion(terreno.id, 'visita_fallida_visitado', 'terreno', { motivo: 'Acceso al sitio cerrado.' })).toMatchObject({ ok: true, sitio: { estado: 14 } });
    expect(aplicarAccion(terreno.id, 'facturar_fallida', 'jefe', { montoFacturar: 25000 })).toMatchObject({ ok: true, sitio: { estado: 12 } });

    const jefe = listarSitios().find(sitio => sitio.id === '0420');
    expect(accionesAlternativas('jefe', jefe).map(accion => accion.id)).toContain('anular');
    expect(aplicarAccion(jefe.id, 'anular', 'jefe', { motivo: 'Asignación duplicada.' })).toMatchObject({ ok: true, sitio: { estado: 13, motivoAnulacion: 'Asignación duplicada.' } });
  });

  it('rechaza evidencias fuera de etapa o por perfiles no asignados', () => {
    expect(registrarEvidencia('0388', 'plano', 'plano.pdf', 'terreno')).toMatchObject({ ok: false });
    expect(registrarEvidencia('0412', 'fotografias', 'fotos.zip', 'terreno')).toMatchObject({ ok: false });
    expect(registrarEvidencia('0388', 'fotomontaje', 'fm.pdf', 'revisor')).toMatchObject({ ok: true });
  });

  it('migra una corrección PN antigua a pendiente y exige cargar una nueva versión', () => {
    const sitios = listarSitios().map(sitio => ({ ...sitio, archivos: [...(sitio.archivos ?? [])] }));
    const sitio = sitios.find(item => item.id === '0388');
    sitio.estado = 7;
    sitio.observacionDestino = 'plano';
    sitio.dibujante = 'Dibujante 2';
    local.setItem('egc-demo-v3', JSON.stringify({ sitios, estados: ESTADOS_BASE, ordenEstados: ESTADOS_BASE.map(estado => estado.id) }));

    expect(listarSitios().find(item => item.id === '0388')).toMatchObject({ observacionDestino: 'dibujante', correccionPendiente: true });
    expect(aplicarAccion('0388', 'corregir', 'dibujante')).toMatchObject({ ok: false });
    expect(registrarEvidencia('0388', 'plano', 'PN-0388-corregido.dwg', 'dibujante')).toMatchObject({ ok: true, sitio: { correccionPendiente: false } });
    expect(aplicarAccion('0388', 'corregir', 'dibujante')).toMatchObject({ ok: true, sitio: { estado: 6 } });
  });

  it('migra los destinos antiguos plano y revisor a una bandeja capaz de cerrar la corrección', () => {
    const sitios = listarSitios().map(sitio => ({ ...sitio }));
    sitios.find(sitio => sitio.id === '0388').estado = 7;
    sitios.find(sitio => sitio.id === '0388').observacionDestino = 'plano';
    sitios.find(sitio => sitio.id === '0388').responsable = 'Revisor';
    sitios.find(sitio => sitio.id === '0431').estado = 7;
    sitios.find(sitio => sitio.id === '0431').observacionDestino = 'revisor';
    sitios.find(sitio => sitio.id === '0431').responsable = 'Revisor';
    local.setItem('egc-demo-v3', JSON.stringify({ sitios, estados: ESTADOS_BASE, ordenEstados: ESTADOS_BASE.map(estado => estado.id) }));

    expect(listarSitios().find(sitio => sitio.id === '0388')).toMatchObject({ observacionDestino: 'dibujante', responsable: 'Dibujante 2' });
    expect(listarSitios().find(sitio => sitio.id === '0431')).toMatchObject({ observacionDestino: 'terreno', responsable: 'Equipo B' });
  });

  it('mantiene las acciones canónicas limitadas a los 15 índices estables', () => {
    for (const accion of ACCIONES) {
      expect(accion.desde).toBeGreaterThanOrEqual(0);
      expect(accion.desde).toBeLessThan(ESTADOS_BASE.length);
      expect(accion.hacia).toBeGreaterThanOrEqual(0);
      expect(accion.hacia).toBeLessThan(ESTADOS_BASE.length);
    }
  });

  it('detecta duplicados de Entel sin depender de mayúsculas y guarda cliente canónico', () => {
    expect(buscarExistente({ cliente: 'ENTEL', nemonico: '0431', alternativa: 'a', intento: 1 })).toMatchObject({
      id: '0431', nombre: 'Valle Sur',
    });
    expect(buscarExistente({ cliente: 'Entel', nemonico: '0431', alternativa: 'B', intento: 1 })).toBeNull();
    expect(buscarExistente({ cliente: 'Entel', nemonico: '0431', alternativa: 'A', intento: 2 })).toBeNull();

    const creado = registrarSitio({
      id: '0445', nombre: 'Mirador Sur', cliente: 'ENTEL', nemonico: 'mirador-sur',
      alternativa: 'a', intento: 1, tipo: 'Survey', comuna: 'Puente Alto · Metropolitana',
      equipo: 'Equipo A', plazo: '2026-12-20',
    });
    expect(creado).toMatchObject({ cliente: 'Entel', nemonico: 'MIRADOR-SUR', alternativa: 'A' });
    expect(buscarExistente({ cliente: 'entel', nemonico: 'MIRADOR-SUR', alternativa: 'A', intento: 1 })).toMatchObject({
      id: '0445', nombre: 'Mirador Sur',
    });
  });

  it('migra registros previos con cliente ENTEL en mayúsculas a Entel', () => {
    const sitios = listarSitios().map(sitio => ({ ...sitio }));
    sitios.find(sitio => sitio.id === '0431').cliente = 'ENTEL';
    local.setItem('egc-demo-v3', JSON.stringify({ sitios, estados: ESTADOS_BASE, ordenEstados: ESTADOS_BASE.map(estado => estado.id) }));

    expect(listarSitios().find(sitio => sitio.id === '0431').cliente).toBe('Entel');
  });

  it('asigna coordenadas válidas al crear un sitio nuevo para mostrarlo en el mapa', () => {
    expect(coordenadasPorComuna('Concepción · Biobío')).toEqual({ latitud: -36.8201, longitud: -73.0444, elevacion: 15 });
    expect(resolverCoordenadas({ comuna: 'Comuna Nueva' })).toEqual({ latitud: -33.4489, longitud: -70.6693, elevacion: 570 });

    const creado = registrarSitio({
      id: '0499', nombre: 'Cerro Caracol', cliente: 'WOM', nemonico: 'CARACOL',
      alternativa: 'A', intento: 1, tipo: 'Drone', comuna: 'Concepción · Biobío',
      equipo: 'Equipo B', plazo: '2026-12-22',
    });
    expect(creado).toMatchObject({ latitud: -36.8201, longitud: -73.0444, elevacion: 15 });
  });

  it('permite cambiar la cuadrilla activa de Terreno a Equipo B manteniendo aislamiento por equipo', () => {
    const nuevoB = registrarSitio({
      id: '0488', nombre: 'Lomas B', cliente: 'Entel', nemonico: 'LOMAS-B',
      alternativa: 'A', intento: 1, tipo: 'LVES', comuna: 'Santiago · Metropolitana',
      equipo: 'Equipo B', plazo: '2026-12-22',
    });
    aplicarAccion(nuevoB.id, 'programar', 'jefe');
    expect(obtenerEquipoTerrenoActivo()).toBe('Equipo A');
    expect(esPropio('terreno', listarSitios().find(s => s.id === nuevoB.id))).toBe(false);

    fijarEquipoTerrenoActivo('Equipo B');
    expect(obtenerEquipoTerrenoActivo()).toBe('Equipo B');
    expect(esPropio('terreno', listarSitios().find(s => s.id === nuevoB.id))).toBe(true);
    expect(esPropio('terreno', listarSitios().find(s => s.id === '0412'))).toBe(false);
    expect(aplicarAccion(nuevoB.id, 'visita', 'terreno')).toMatchObject({ ok: true, sitio: { estado: 2 } });
    expect(registrarEvidencia(nuevoB.id, 'fotografias', 'fotos-b.zip', 'terreno')).toMatchObject({ ok: true });
    expect(aplicarAccion('0412', 'visita', 'terreno')).toMatchObject({ ok: false });
  });

  it('calcula atrasos dinámicamente contra la fecha actual y limpia atraso en estados entregados o cerrados', () => {
    const hoy = new Date(2026, 11, 13);
    expect(calcularAtrasoSitio({ plazo: '10-12-2026', estado: 2 }, hoy)).toBe(true);
    expect(calcularAtrasoSitio({ plazo: '15-12-2026', estado: 2 }, hoy)).toBe(false);
    expect(calcularAtrasoSitio({ plazo: '10-12-2026', estado: 9 }, hoy)).toBe(false);
    expect(calcularAtrasoSitio({ plazo: '10-12-2026', estado: 12 }, hoy)).toBe(false);
    expect(calcularAtrasoSitio({ plazo: '10-12-2026', estado: 13 }, hoy)).toBe(false);

    const semilla = listarSitios();
    expect(semilla.filter(s => s.atraso).map(s => s.id).sort()).toEqual(['0377', '0388', '0412']);
    expect(semilla.filter(s => !s.atraso).map(s => s.id).sort()).toEqual(['0420', '0431']);
  });

  it('persiste validación RF en visitas WOM y metadatos Drive en evidencias', () => {
    const rfRes = aplicarAccion('0412', 'visita', 'terreno', {
      validacionRf: {
        factibilidad: 'Factible',
        tecnologia: '4G LTE / 5G NR',
        orientacion: '0° / 120° / 240°',
        observacion: 'Línea de vista despejada',
      },
    });
    expect(rfRes.ok).toBe(true);
    expect(rfRes.sitio.validacionRf).toMatchObject({
      factibilidad: 'Factible',
      tecnologia: '4G LTE / 5G NR',
      orientacion: '0° / 120° / 240°',
      observacion: 'Línea de vista despejada',
    });
    expect(rfRes.sitio.historial.at(-1).texto).toContain('RF Factible');

    const evRes = registrarEvidencia('0412', 'informe', 'informe-cerro-alegre.xlsx', 'terreno', {
      url: 'https://drive.google.com/drive/folders/egc-0412-informe',
      nota: 'Revisado en terreno',
    });
    expect(evRes.ok).toBe(true);
    expect(evRes.sitio.archivos.find(a => a.tipo === 'informe')).toMatchObject({
      nombre: 'informe-cerro-alegre.xlsx',
      url: 'https://drive.google.com/drive/folders/egc-0412-informe',
      nota: 'Revisado en terreno',
    });
  });

  it('incrementa rondas de revisión y registra número y canal de entrega', () => {
    const r1 = revisarInforme('0388', 'observar', 'Corregir nota técnica', 'terreno');
    expect(r1.ok).toBe(true);
    expect(r1.sitio.rondaRevision).toBe(1);
    expect(aplicarAccion('0388', 'corregir', 'terreno').ok).toBe(true);
    const r2 = revisarInforme('0388', 'aprobar');
    expect(r2.ok).toBe(true);
    expect(r2.sitio.rondaRevision).toBe(2);
    const entrega = aplicarAccion('0388', 'entregar', 'revisor', { canalEntrega: 'correo' });
    expect(entrega.ok).toBe(true);
    expect(entrega.sitio).toMatchObject({ entregaNumero: 1, canalEntrega: 'correo' });
    expect(entrega.sitio.historial.at(-1).texto).toContain('por correo');
  });

  it('permite revertir una visita fallida dentro de 60 minutos y bloquea tras vencer el plazo', () => {
    const t0 = 1_700_000_000_000;
    const fallida = aplicarAccion('0412', 'visita_fallida', 'terreno', { motivo: 'Lluvia intensa', ahora: t0 });
    expect(fallida.ok).toBe(true);
    expect(fallida.sitio.estado).toBe(14);
    expect(esVisitaFallida(fallida.sitio)).toBe(true);
    expect(tiempoRestanteReversionFallida(fallida.sitio, t0 + 15 * 60 * 1000)).toBe(45 * 60 * 1000);
    expect(puedeRevertirVisitaFallida('terreno', fallida.sitio, t0 + 30 * 60 * 1000)).toBe(true);
    expect(puedeRevertirVisitaFallida('revisor', fallida.sitio, t0 + 30 * 60 * 1000)).toBe(false);
    expect(puedeRevertirVisitaFallida('terreno', fallida.sitio, t0 + VENTANA_REVERSION_FALLIDA_MS + 1000)).toBe(false);

    // Expirado -> bloquea
    const vencido = revertirVisitaFallida('0412', 'terreno', { ahora: t0 + VENTANA_REVERSION_FALLIDA_MS + 1000 });
    expect(vencido).toMatchObject({ ok: false, error: expect.stringContaining('60 minutos') });

    // Dentro de la ventana -> revierte al estado previo (Visita programada = 1)
    const revertido = revertirVisitaFallida('0412', 'terreno', { motivo: 'Despejó el clima', ahora: t0 + 20 * 60 * 1000 });
    expect(revertido.ok).toBe(true);
    expect(revertido.sitio.estado).toBe(1);
    expect(esVisitaFallida(revertido.sitio)).toBe(false);
    expect(revertido.sitio.historial.at(-1).texto).toContain('revirtió la visita fallida');
    expect(aplicarAccion('0412', 'visita', 'terreno').ok).toBe(true);
  });

  it('permite editar y eliminar estados personalizados protegiendo los 15 canónicos y reubicando sitios', () => {
    const c1 = crearEstadoPersonalizado({ nombre: 'Validación HSE', fase: 'terreno', despuesDe: 0, responsableRol: 'terreno', subtitulo: 'Checklist previo' }, 'jefe');
    const c2 = crearEstadoPersonalizado({ nombre: 'VoBo Municipal', fase: 'revision', despuesDe: 6, responsableRol: 'revisor', subtitulo: 'Permiso comunal' }, 'jefe');
    expect(c1.ok && c2.ok).toBe(true);

    // Avanzamos un sitio (0420 en estado 0) a c1
    const paso = aplicarAccion('0420', 'programar', 'jefe');
    expect(paso.ok).toBe(true);
    expect(paso.sitio.estado).toBe(c1.estado.index);

    // Editar etiqueta/subtítulo de una etapa base está permitido para adaptar la plantilla a otra empresa,
    // pero otros roles no pueden editar
    expect(editarEstadoPersonalizado('base-0', { nombre: 'Ingreso de requerimiento', subtitulo: 'Recepción inicial' }, 'jefe')).toMatchObject({
      ok: true,
      estado: { id: 'base-0', nombre: 'Ingreso de requerimiento', subtitulo: 'Recepción inicial' },
    });
    expect(editarEstadoPersonalizado(c1.estado.id, { nombre: 'Permiso HSE' }, 'revisor')).toMatchObject({ ok: false });
    const editado = editarEstadoPersonalizado(c1.estado.id, {
      nombre: 'Permiso HSE',
      fase: 'planificacion',
      responsableRol: 'jefe',
      despuesDe: 'base-1',
      subtitulo: 'Checklist actualizado',
    }, 'jefe');
    expect(editado.ok).toBe(true);
    expect(editado.estado).toMatchObject({ nombre: 'Permiso HSE', fase: 'planificacion', responsableRol: 'jefe', subtitulo: 'Checklist actualizado' });
    // El sitio 0420 en esa etapa actualiza su responsable
    expect(listarSitios().find(s => s.id === '0420').responsable).toBe('Jefe de área');

    // No permite eliminar estado canónico ni desde otro rol
    expect(eliminarEstadoPersonalizado('base-2', 'jefe')).toMatchObject({ ok: false });
    expect(eliminarEstadoPersonalizado(c1.estado.id, 'terreno')).toMatchObject({ ok: false });

    // Eliminar c1 debe reubicar al sitio 0420 en su etapa base y reindexar c2 sin romperse
    const borrado = eliminarEstadoPersonalizado(c1.estado.id, 'jefe');
    expect(borrado.ok).toBe(true);
    expect(borrado.sitiosReubicados).toContain('0420');
    expect(listarEstados().some(e => e.id === c1.estado.id)).toBe(false);
    const c2Actual = listarEstados().find(e => e.id === c2.estado.id);
    expect(c2Actual).toBeTruthy();
    expect(c2Actual.index).toBe(15);
    const sitioReubicado = listarSitios().find(s => s.id === '0420');
    expect(sitioReubicado.estado).toBeLessThan(15);
    expect(sitioReubicado.historial.at(-1).texto).toContain('eliminó la etapa «Permiso HSE»');
  });
});
