import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fechaLocalISO, inicializarFechaCalendario, normalizarIdentidadAsignacion } from './asignacion-flow.js';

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

  it('limita cliente y equipo a las opciones de la operación actual', () => {
    const cliente = asignacionHtml.match(/<select[^>]*id="cliente"[^>]*>(.*?)<\/select>/)?.[1] ?? '';
    const equipo = asignacionHtml.match(/<select[^>]*id="equipo"[^>]*>(.*?)<\/select>/)?.[1] ?? '';
    expect(cliente).toContain('<option>Entel</option>');
    expect(cliente).toContain('<option>WOM</option>');
    expect(cliente).not.toMatch(/Claro|Movistar/);
    expect(equipo).not.toContain('Contratista 1');
  });

  it('normaliza la identidad conservando el formato canónico de Entel y WOM', () => {
    expect(normalizarIdentidadAsignacion({
      cliente: '  entel  ', nemonico: ' mirador-sur ', alternativa: ' a ', intento: '1',
    })).toEqual({
      cliente: 'Entel', nemonico: 'MIRADOR-SUR', alternativa: 'A', intento: 1,
    });
    expect(normalizarIdentidadAsignacion({
      cliente: 'wom', nemonico: '0388', alternativa: 'b', intento: 2,
    })).toEqual({
      cliente: 'WOM', nemonico: '0388', alternativa: 'B', intento: 2,
    });
  });

  it('incluye campos de geolocalización y comunas sugeridas para ubicar nuevos sitios en el mapa', () => {
    expect(asignacionHtml).toContain('id="latitud"');
    expect(asignacionHtml).toContain('id="longitud"');
    expect(asignacionHtml).toContain('id="elevacion"');
    expect(asignacionHtml).toContain('id="comunas-sugeridas"');
  });
});
