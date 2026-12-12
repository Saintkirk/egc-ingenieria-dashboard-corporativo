import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aplicarAccion, esPropio, listarSitios, reagendarVisita, registrarSitio, reiniciarDemo } from './store.js';

const storage = new Map();
beforeEach(() => {
  storage.clear();
  vi.stubGlobal('localStorage', {
    getItem: key => storage.has(key) ? storage.get(key) : null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: key => storage.delete(key),
  });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 12, 12, 0, 0)); // 12-12-2026
  reiniciarDemo();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const sitio = id => listarSitios().find(item => item.id === id);
const nuevoSitio = (id, fecha = '2026-12-01', equipo = 'Equipo A') => registrarSitio({ id, nombre: `Sitio ${id}`, cliente: 'WOM', nemonico: id, alternativa: 'A', intento: 1, tipo: 'LVES', comuna: 'Renca · Metropolitana', equipo, plazo: fecha });

describe('programar la visita con fecha y equipo', () => {
  it('fija fecha, equipo, responsable y plazo proyectado', () => {
    nuevoSitio('0701');
    const result = aplicarAccion('0701', 'programar', 'jefe', { fechaProgramada: '2026-12-16', equipo: 'Equipo B' });
    expect(result).toMatchObject({ ok: true, sitio: { estado: 1, visitaProgramada: '2026-12-16', equipo: 'Equipo B', responsable: 'Equipo B', plazo: '23-12-2026', atraso: false } });
    expect(sitio('0701').historial.at(-1).texto).toBe('Jefe programó la visita para 2026-12-16 · Equipo B');
    // El cambio de equipo mueve el sitio a la bandeja de Equipo B.
    expect(esPropio('terreno-b', sitio('0701'))).toBe(true);
    expect(esPropio('terreno-a', sitio('0701'))).toBe(false);
  });

  it('rechaza fechas pasadas o inválidas y equipos fuera del catálogo, sin cambiar el estado', () => {
    nuevoSitio('0702');
    expect(aplicarAccion('0702', 'programar', 'jefe', { fechaProgramada: '2026-12-11', equipo: 'Equipo A' })).toMatchObject({ ok: false, error: expect.stringContaining('pasada') });
    expect(aplicarAccion('0702', 'programar', 'jefe', { fechaProgramada: '16-12-2026', equipo: 'Equipo A' })).toMatchObject({ ok: false });
    expect(aplicarAccion('0702', 'programar', 'jefe', { fechaProgramada: '2026-12-16', equipo: 'Equipo Z' })).toMatchObject({ ok: false, error: expect.stringContaining('equipo') });
    expect(sitio('0702')).toMatchObject({ estado: 0, visitaProgramada: '2026-12-01', equipo: 'Equipo A' });
  });

  it('acepta programar para hoy', () => {
    nuevoSitio('0703');
    expect(aplicarAccion('0703', 'programar', 'jefe', { fechaProgramada: '2026-12-12', equipo: 'Equipo A' })).toMatchObject({ ok: true, sitio: { visitaProgramada: '2026-12-12' } });
  });

  it('solo el jefe programa', () => {
    nuevoSitio('0704');
    expect(aplicarAccion('0704', 'programar', 'terreno-a', { fechaProgramada: '2026-12-16', equipo: 'Equipo A' })).toMatchObject({ ok: false });
  });
});

describe('reagendar la visita', () => {
  const programado = (id, fecha = '2026-12-15', equipo = 'Equipo A') => {
    nuevoSitio(id);
    expect(aplicarAccion(id, 'programar', 'jefe', { fechaProgramada: fecha, equipo })).toMatchObject({ ok: true });
  };

  it('mueve la fecha, el equipo y el plazo, y deja constancia en el historial', () => {
    programado('0711');
    const result = reagendarVisita('0711', { fecha: '2026-12-20', equipo: 'Equipo B' }, 'jefe');
    expect(result).toMatchObject({ ok: true, sitio: { estado: 1, visitaProgramada: '2026-12-20', equipo: 'Equipo B', responsable: 'Equipo B', plazo: '27-12-2026', reagendamientos: 1 } });
    expect(sitio('0711').historial.at(-1)).toMatchObject({ texto: 'Jefe reagendó la visita para 2026-12-20 · Equipo B (antes 2026-12-15 · Equipo A)', estado: null });
  });

  it('sin equipo conserva el actual', () => {
    programado('0712', '2026-12-15', 'Equipo B');
    expect(reagendarVisita('0712', { fecha: '2026-12-18' }, 'jefe')).toMatchObject({ ok: true, sitio: { equipo: 'Equipo B', visitaProgramada: '2026-12-18' } });
  });

  it('solo lo hace el jefe', () => {
    programado('0713');
    expect(reagendarVisita('0713', { fecha: '2026-12-20' }, 'terreno-a')).toMatchObject({ ok: false, error: expect.stringContaining('jefe') });
    expect(reagendarVisita('0713', { fecha: '2026-12-20' }, 'revisor')).toMatchObject({ ok: false });
  });

  it('solo mientras la visita no se ha realizado', () => {
    nuevoSitio('0714');
    expect(reagendarVisita('0714', { fecha: '2026-12-20' }, 'jefe')).toMatchObject({ ok: false, error: expect.stringContaining('Recibido') });
    programado('0715');
    aplicarAccion('0715', 'visita', 'terreno-a');
    expect(reagendarVisita('0715', { fecha: '2026-12-20' }, 'jefe')).toMatchObject({ ok: false, error: expect.stringContaining('Visitado') });
  });

  it('rechaza fechas pasadas, equipos inválidos y reagendar a la misma fecha y equipo', () => {
    programado('0716');
    expect(reagendarVisita('0716', { fecha: '2026-12-10' }, 'jefe')).toMatchObject({ ok: false, error: expect.stringContaining('pasada') });
    expect(reagendarVisita('0716', { fecha: '2026-12-20', equipo: 'Equipo Z' }, 'jefe')).toMatchObject({ ok: false });
    expect(reagendarVisita('0716', { fecha: '2026-12-15', equipo: 'Equipo A' }, 'jefe')).toMatchObject({ ok: false, error: expect.stringContaining('ya está programada') });
    expect(sitio('0716')).toMatchObject({ visitaProgramada: '2026-12-15', equipo: 'Equipo A' });
  });

  it('un sitio con la visita vencida sale del atraso al reagendarlo', () => {
    // 0412 está programado para el 28-11; su plazo proyectado venció.
    expect(sitio('0412')).toMatchObject({ estado: 1, atraso: true });
    expect(reagendarVisita('0412', { fecha: '2026-12-14' }, 'jefe')).toMatchObject({ ok: true, sitio: { plazo: '21-12-2026', atraso: false } });
  });
});
