import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fechaLocalISO, inicializarFechaCalendario } from './asignacion-flow.js';

const asignacionHtml = readFileSync(new URL('../asignacion.html', import.meta.url), 'utf8');

describe('fecha del plazo de asignación', () => {
  it('formatea la fecha usando componentes locales y ceros iniciales', () => {
    const fecha = new Date(2026, 11, 5, 23, 59, 59);
    expect(fechaLocalISO(fecha)).toBe('2026-12-05');
  });

  it('inicializa un campo vacío con hoy y preserva una fecha ya ingresada', () => {
    const hoy = new Date(2026, 0, 9, 12);
    const vacio = { value: '' };
    const seleccionado = { value: '2026-01-15' };

    inicializarFechaCalendario(vacio, hoy);
    inicializarFechaCalendario(seleccionado, hoy);

    expect(vacio.value).toBe('2026-01-09');
    expect(seleccionado.value).toBe('2026-01-15');
  });

  it('no mantiene una fecha de ejemplo fija en la plantilla', () => {
    const input = asignacionHtml.match(/<input[^>]*id="plazo"[^>]*>/)?.[0] ?? '';
    expect(input).toContain('type="date"');
    expect(input).not.toMatch(/\bvalue=/);
  });
});
