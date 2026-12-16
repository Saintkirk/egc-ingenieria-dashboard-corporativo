import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { aplicarAccion, editarSitio, esPropio, formatearMonto, listarSitios, montoValido, puedeEditarCampo, registrarSitio, reiniciarDemo } from './store.js';

const storage = new Map();
beforeEach(() => {
  storage.clear();
  vi.stubGlobal('localStorage', {
    getItem: key => storage.has(key) ? storage.get(key) : null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: key => storage.delete(key),
  });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 12, 12, 0, 0));
  reiniciarDemo();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const sitio = id => listarSitios().find(item => item.id === id);
const nuevoSitio = id => registrarSitio({ id, nombre: `Sitio ${id}`, cliente: 'WOM', nemonico: id, alternativa: 'A', intento: 1, tipo: 'LVES', comuna: 'Renca · Metropolitana', equipo: 'Equipo A', plazo: '2026-12-20' });

describe('el jefe edita un sitio', () => {
  it('cambia nombre, comuna, tipo, equipo y monto antes de la visita, y deja historial', () => {
    nuevoSitio('0801');
    const result = editarSitio('0801', { nombre: '  Cerro   Azul ', comuna: 'Quilicura · Metropolitana', tipo: 'TSS Nuevo', equipo: 'Equipo B', montoFacturar: '180000' }, 'jefe');
    expect(result).toMatchObject({ ok: true, cambios: ['nombre', 'comuna', 'tipo', 'equipo', 'montoFacturar'] });
    expect(sitio('0801')).toMatchObject({ nombre: 'Cerro Azul', comuna: 'Quilicura · Metropolitana', tipo: 'TSS Nuevo', equipo: 'Equipo B', montoFacturar: 180000 });
    expect(sitio('0801').historial.at(-1)).toMatchObject({ estado: null, texto: expect.stringContaining('nombre: Sitio 0801 → Cerro Azul') });
    expect(sitio('0801').historial.at(-1).texto).toContain('equipo: Equipo A → Equipo B');
    expect(esPropio('terreno-b', sitio('0801'))).toBe(true);
  });

  it('con la visita programada, cambiar el equipo también cambia el responsable', () => {
    nuevoSitio('0802');
    aplicarAccion('0802', 'programar', 'jefe', { fechaProgramada: '2026-12-15', equipo: 'Equipo A' });
    expect(editarSitio('0802', { equipo: 'Equipo B' }, 'jefe')).toMatchObject({ ok: true, sitio: { equipo: 'Equipo B', responsable: 'Equipo B' } });
  });

  it('después de la visita bloquea tipo y equipo, pero permite nombre, comuna y monto', () => {
    // 0431 está en «En dibujo».
    expect(puedeEditarCampo(sitio('0431'), 'tipo')).toBe(false);
    expect(puedeEditarCampo(sitio('0431'), 'nombre')).toBe(true);
    expect(editarSitio('0431', { tipo: 'LVES' }, 'jefe')).toMatchObject({ ok: false, error: expect.stringContaining('antes de registrar la visita') });
    expect(editarSitio('0431', { equipo: 'Equipo A' }, 'jefe')).toMatchObject({ ok: false });
    expect(editarSitio('0431', { nombre: 'Valle Sur Poniente', montoFacturar: 95000 }, 'jefe')).toMatchObject({ ok: true, sitio: { nombre: 'Valle Sur Poniente', montoFacturar: 95000, tipo: 'Survey' } });
  });

  it('un monto vacío borra el monto', () => {
    nuevoSitio('0803');
    editarSitio('0803', { montoFacturar: 50000 }, 'jefe');
    expect(editarSitio('0803', { montoFacturar: '' }, 'jefe')).toMatchObject({ ok: true, sitio: { montoFacturar: null } });
    expect(sitio('0803').historial.at(-1).texto).toContain('$50.000 → sin monto');
  });

  it('valida los datos', () => {
    nuevoSitio('0804');
    expect(editarSitio('0804', { nombre: '   ' }, 'jefe')).toMatchObject({ ok: false, error: expect.stringContaining('nombre') });
    expect(editarSitio('0804', { nombre: 'x'.repeat(81) }, 'jefe')).toMatchObject({ ok: false });
    expect(editarSitio('0804', { comuna: '' }, 'jefe')).toMatchObject({ ok: false });
    expect(editarSitio('0804', { tipo: 'Inspección' }, 'jefe')).toMatchObject({ ok: false });
    expect(editarSitio('0804', { equipo: 'Equipo Z' }, 'jefe')).toMatchObject({ ok: false });
    for (const monto of [0, -10, 12.5, 'abc']) expect(editarSitio('0804', { montoFacturar: monto }, 'jefe')).toMatchObject({ ok: false });
    expect(editarSitio('0804', { nombre: 'Sitio 0804', equipo: 'Equipo A' }, 'jefe')).toMatchObject({ ok: false, error: 'No hay cambios para guardar.' });
    expect(sitio('0804')).toMatchObject({ nombre: 'Sitio 0804', comuna: 'Renca · Metropolitana', tipo: 'LVES', equipo: 'Equipo A' });
  });

  it('ignora campos de identidad: no cambian aunque se envíen', () => {
    nuevoSitio('0805');
    editarSitio('0805', { nombre: 'Nuevo nombre', cliente: 'Entel', nemonico: '9999', alternativa: 'Z', intento: 7 }, 'jefe');
    expect(sitio('0805')).toMatchObject({ cliente: 'WOM', nemonico: '0805', alternativa: 'A', intento: 1, nombre: 'Nuevo nombre' });
  });

  it('solo el jefe edita', () => {
    for (const actor of ['revisor', 'terreno-a', 'dibujante-2']) {
      expect(editarSitio('0412', { nombre: 'Otro' }, actor)).toMatchObject({ ok: false, error: expect.stringContaining('jefe') });
    }
  });

  it('un sitio anulado o facturado ya no se edita', () => {
    aplicarAccion('0420', 'anular', 'jefe', { motivo: 'Duplicado.' });
    expect(puedeEditarCampo(sitio('0420'), 'nombre')).toBe(false);
    expect(editarSitio('0420', { nombre: 'Otro' }, 'jefe')).toMatchObject({ ok: false, error: expect.stringContaining('Anulado') });
  });
});

describe('monto a facturar en la asignación', () => {
  const asignar = (id, montoFacturar) => registrarSitio({ id, nombre: `Sitio ${id}`, cliente: 'Entel', nemonico: id, alternativa: 'A', intento: 1, tipo: 'Survey', comuna: 'Maipú · Metropolitana', equipo: 'Equipo A', plazo: '2026-12-20', montoFacturar });

  it('se guarda al crear la asignación y queda en el historial', () => {
    asignar('0901', '245000');
    expect(sitio('0901')).toMatchObject({ montoFacturar: 245000, estado: 0 });
    expect(sitio('0901').historial[0].texto).toBe('Jefe registró la asignación con monto $245.000');
  });

  it('es opcional: sin monto el sitio queda sin monto y se puede cargar después', () => {
    asignar('0902', '');
    expect(sitio('0902').montoFacturar).toBeNull();
    expect(sitio('0902').historial[0].texto).toBe('Jefe registró la asignación');
    expect(editarSitio('0902', { montoFacturar: 120000 }, 'jefe')).toMatchObject({ ok: true, sitio: { montoFacturar: 120000 } });
  });

  it('rechaza montos inválidos', () => {
    for (const monto of ['0', '-5', '10.5', 'abc']) {
      expect(montoValido(monto)).toBe(false);
      expect(() => asignar('0903', monto)).toThrow('Monto no válido');
    }
    expect(montoValido('')).toBe(true);
    expect(montoValido(null)).toBe(true);
    expect(montoValido('1500')).toBe(true);
  });

  it('el monto cargado en la asignación permite facturar sin volver a escribirlo', () => {
    // 0388 llega a «Aprobado por el cliente» y factura con el monto ya guardado.
    editarSitio('0388', { montoFacturar: 310000 }, 'jefe');
    expect(formatearMonto(sitio('0388').montoFacturar)).toBe('$310.000');
    expect(formatearMonto(null)).toBe('Sin monto');
  });

  it('el formulario de asignación y el panel muestran el monto', () => {
    const asignacion = readFileSync(new URL('../asignacion.html', import.meta.url), 'utf8');
    const panel = readFileSync(new URL('../panel.html', import.meta.url), 'utf8');
    expect(asignacion).toMatch(/<input[^>]*id="monto"[^>]*type="number"/);
    expect(asignacion).not.toMatch(/<input[^>]*id="monto"[^>]*required/);
    expect(panel).toContain('<th>Monto a facturar</th>');
  });
});
