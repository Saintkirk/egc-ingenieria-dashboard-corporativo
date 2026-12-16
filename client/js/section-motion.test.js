import { describe, expect, it } from 'vitest';
import { sectionLabel, sectionTargets } from './section-motion.js';

function fakeEl({ tag = 'div', id = '', classes = [], attrs = {}, selectors = {}, heading = '' } = {}) {
  return {
    id,
    matches: selector => selector.split(',').map(part => part.trim()).some(part => {
      if (part.startsWith('.')) return classes.includes(part.slice(1));
      if (part.startsWith('[') && part.endsWith(']')) {
        const inner = part.slice(1, -1);
        if (inner.includes('=')) {
          const [k, raw] = inner.split('=');
          return attrs[k] === raw.replace(/^"|"$/g, '');
        }
        return Object.hasOwn(attrs, inner);
      }
      return tag.toLowerCase() === part.toLowerCase();
    }),
    querySelector: query => {
      if (query in selectors) return selectors[query];
      if (query === 'h2, h3, b' && heading) return { textContent: heading };
      return null;
    },
  };
}

describe('acordeones de secciones (section-motion.js)', () => {
  it('excluye elementos sr-only, role=status, footers, acceso denegado y ocultos', () => {
    const statusSr = fakeEl({ tag: 'p', classes: ['sr-only'], attrs: { role: 'status' } });
    const kpis = fakeEl({ tag: 'section', classes: ['kpis', 'kpis-operativos'] });
    const table = fakeEl({ tag: 'table', classes: ['res', 'tracking-table'] });
    const footer = fakeEl({ tag: 'footer', classes: ['demo-maintenance'] });
    const denied = fakeEl({ tag: 'section', classes: ['card', 'acceso-denegado'] });
    const hiddenEl = fakeEl({ tag: 'div', attrs: { hidden: '' } });

    const targets = sectionTargets({ children: [statusSr, kpis, table, footer, denied, hiddenEl] });
    expect(targets).toEqual([kpis, table]);
  });

  it('asigna títulos descriptivos en detalle y bandeja de revisión sin caer en Sección genérica', () => {
    const progreso = fakeEl({ tag: 'div', classes: ['card'], selectors: { '#detalle-pasos': {} } });
    const ficha = fakeEl({ tag: 'div', classes: ['grid2'], selectors: { '#detalle-datos': {} } });
    const resumenRevisor = fakeEl({ tag: 'div', classes: ['card', 'filtros'], selectors: { '[data-review-count]': {} } });
    const colaRevisor = fakeEl({ tag: 'table', classes: ['res'], selectors: { '[data-review-queue]': {} } });

    expect(sectionLabel(progreso)).toBe('Progreso del sitio');
    expect(sectionLabel(ficha)).toBe('Ficha operativa e historial');
    expect(sectionLabel(resumenRevisor)).toBe('Resumen de bandeja');
    expect(sectionLabel(colaRevisor)).toBe('Expedientes en revisión');
  });
});
