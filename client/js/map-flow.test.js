import { describe, expect, it } from 'vitest';
import { renderWeatherPanelHtml } from './map-flow.js';

const diasDemo = [
  { fecha: '2026-12-15', code: 0, probabilidad: 0, viento: 12, min: 14, max: 26 },
  { fecha: '2026-12-16', code: 2, probabilidad: 25, viento: 18, min: 13, max: 24 },
  { fecha: '2026-12-17', code: 61, probabilidad: 80, viento: 35, min: 11, max: 19 },
];

describe('pronóstico y selección de fechas en el mapa (map-flow.js)', () => {
  it('mantiene visibles los días seleccionables y botón de recuperación ante una fecha inválida o fuera de rango', () => {
    const htmlInvalido = renderWeatherPanelHtml(diasDemo, '');
    expect(htmlInvalido).toContain('Fecha fuera de pronóstico');
    expect(htmlInvalido).toContain('data-reset-forecast-date');
    expect(htmlInvalido).toContain('data-forecast-date="2026-12-15"');
    expect(htmlInvalido).toContain('data-forecast-date="2026-12-16"');
    expect(htmlInvalido).toContain('data-forecast-date="2026-12-17"');

    const htmlFuera = renderWeatherPanelHtml(diasDemo, '1354-01-01');
    expect(htmlFuera).toContain('Fecha fuera de pronóstico');
    expect(htmlFuera).toContain('data-forecast-date="2026-12-15"');
  });

  it('muestra la aptitud climática y resalta el día seleccionado cuando la fecha es válida', () => {
    const htmlValido = renderWeatherPanelHtml(diasDemo, '2026-12-15');
    expect(htmlValido).toContain('Óptimo');
    expect(htmlValido).toContain('is-selected" data-forecast-date="2026-12-15"');
    expect(htmlValido).not.toContain('Fecha fuera de pronóstico');
  });
});
