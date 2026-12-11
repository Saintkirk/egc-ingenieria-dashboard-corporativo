import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ACCIONES, ESTADOS, ESTADOS_BASE, listarEstados, listarSitios, contarPorEstado,
  crearEstadoPersonalizado, accionSiguiente, motivoBloqueo, aplicarAccion, reiniciarDemo, hidratarDesdeApi,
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
    expect(crearEstadoPersonalizado({ nombre: 'Recibido', fase: 'terreno', despuesDe: 0, responsableRol: 'jefe' }, 'jefe')).toMatchObject({ ok: false });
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
      'Recibido', 'Visita programada', 'Visitado', 'Validación HSE', 'Evidencias completas',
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

  it('mantiene las acciones canónicas limitadas a los 15 índices estables', () => {
    for (const accion of ACCIONES) {
      expect(accion.desde).toBeGreaterThanOrEqual(0);
      expect(accion.desde).toBeLessThan(ESTADOS_BASE.length);
      expect(accion.hacia).toBeGreaterThanOrEqual(0);
      expect(accion.hacia).toBeLessThan(ESTADOS_BASE.length);
    }
  });
});
