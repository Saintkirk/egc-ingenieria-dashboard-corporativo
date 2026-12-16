import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aplicarAccion, listarSitios, plazoDelSitio, registrarSitio, reiniciarDemo, reagendarSitioLocal, revisarInforme } from './store.js';
import { isOverdue, siteDeadline, todayIso } from '../../shared/workflow.ts';

const storage = new Map();
beforeEach(() => {
  storage.clear();
  vi.stubGlobal('localStorage', {
    getItem: key => storage.has(key) ? storage.get(key) : null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: key => storage.delete(key),
  });
  // Reloj fijo: 12-12-2026 al mediodía, hora local.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 12, 12, 0, 0));
  reiniciarDemo();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const sitio = id => listarSitios().find(item => item.id === id);
const nuevoSitio = (id, fecha, equipo = 'Equipo A') => registrarSitio({ id, nombre: `Sitio ${id}`, cliente: 'Entel', nemonico: id, alternativa: 'A', intento: 1, tipo: 'LVES', comuna: 'Renca · Metropolitana', equipo, plazo: fecha });

describe('regla compartida de plazo y atraso', () => {
  it('el plazo es la visita realizada + 7; sin visita, se proyecta desde la programada', () => {
    expect(siteDeadline({ completed: '2026-12-01', scheduled: '2026-11-20' })).toBe('2026-12-08');
    expect(siteDeadline({ completed: null, scheduled: '2026-11-20' })).toBe('2026-11-27');
    expect(siteDeadline({ completed: 'mal', scheduled: null })).toBeNull();
    expect(siteDeadline({ completed: '2026-12-28' })).toBe('2027-01-04');
  });

  it('marca atraso solo antes de la entrega y después del día del plazo', () => {
    expect(isOverdue(3, '2026-12-11', '2026-12-12')).toBe(true);
    expect(isOverdue(3, '2026-12-12', '2026-12-12')).toBe(false); // el día del plazo aún está a tiempo
    expect(isOverdue(9, '2026-12-01', '2026-12-12')).toBe(false); // Entregado
    expect(isOverdue(12, '2026-12-01', '2026-12-12')).toBe(false); // Facturado
    expect(isOverdue(13, '2026-12-01', '2026-12-12')).toBe(false); // Anulado
    expect(isOverdue(14, '2026-12-01', '2026-12-12')).toBe(false); // Visita fallida
    expect(isOverdue(3, null, '2026-12-12')).toBe(false);
  });

  it('usa la fecha local de hoy', () => {
    expect(todayIso()).toBe('2026-12-12');
  });
});

describe('plazo y atraso en los sitios de la demo', () => {
  it('se calculan desde las fechas, no desde un valor fijo', () => {
    // Reloj fijo al 12-12-2026: 0388 visitado hace 9 días (03-12) venció el 10-12;
    // 0431 visitado hace 2 días (10-12) vence el 17-12 y está en plazo.
    expect(sitio('0388')).toMatchObject({ visitaRealizada: '2026-12-03', plazo: '10-12-2026', atraso: true });
    expect(plazoDelSitio(sitio('0388'))).toBe('2026-12-10');
    expect(sitio('0431')).toMatchObject({ visitaRealizada: '2026-12-10', plazo: '17-12-2026', atraso: false });
    expect(plazoDelSitio(sitio('0431'))).toBe('2026-12-17');
  });

  it('un sitio con visita futura está a tiempo y se atrasa cuando pasa el plazo', () => {
    nuevoSitio('0601', '2026-12-10');
    expect(sitio('0601')).toMatchObject({ plazo: '17-12-2026', atraso: false });
    vi.setSystemTime(new Date(2026, 11, 18, 9, 0, 0));
    expect(sitio('0601').atraso).toBe(true);
  });

  it('registrar la visita fija el plazo en la fecha real + 7', () => {
    nuevoSitio('0602', '2026-12-01');
    aplicarAccion('0602', 'programar', 'jefe');
    expect(sitio('0602')).toMatchObject({ plazo: '08-12-2026', atraso: true });
    expect(aplicarAccion('0602', 'visita', 'terreno-a', { fechaVisita: '2026-12-09' })).toMatchObject({ ok: true, sitio: { visitaRealizada: '2026-12-09', plazo: '16-12-2026', atraso: false } });
  });

  it('sin fecha, la visita se registra hoy; una fecha futura o inválida se rechaza', () => {
    nuevoSitio('0603', '2026-12-05');
    aplicarAccion('0603', 'programar', 'jefe');
    expect(aplicarAccion('0603', 'visita', 'terreno-a', { fechaVisita: '2026-12-13' })).toMatchObject({ ok: false, error: expect.stringContaining('futura') });
    expect(aplicarAccion('0603', 'visita', 'terreno-a', { fechaVisita: '12/12/2026' })).toMatchObject({ ok: false });
    expect(aplicarAccion('0603', 'visita', 'terreno-a')).toMatchObject({ ok: true, sitio: { visitaRealizada: '2026-12-12', plazo: '19-12-2026' } });
  });

  it('reagendar una visita pendiente mueve el plazo proyectado', () => {
    nuevoSitio('0604', '2026-12-01');
    expect(sitio('0604').atraso).toBe(true);
    reagendarSitioLocal('0604', '2026-12-15');
    expect(sitio('0604')).toMatchObject({ plazo: '22-12-2026', atraso: false });
  });

  it('el atraso se apaga al entregar al cliente y no antes', () => {
    // 0388 está en revisión con plazo vencido; la aprobación interna no lo saca del atraso.
    expect(sitio('0388').atraso).toBe(true);
    expect(revisarInforme('0388', 'aprobar')).toMatchObject({ ok: true, sitio: { estado: 8, atraso: true } });
    expect(aplicarAccion('0388', 'entregar', 'revisor')).toMatchObject({ ok: true, sitio: { estado: 9, atraso: false } });
  });

  it('un sitio anulado deja de contar como atrasado', () => {
    expect(sitio('0412').atraso).toBe(true);
    expect(aplicarAccion('0412', 'anular_programado', 'jefe', { motivo: 'Cliente canceló.' })).toMatchObject({ ok: true, sitio: { estado: 13, atraso: false } });
  });
});
