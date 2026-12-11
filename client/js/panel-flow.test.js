import { describe, expect, it } from 'vitest';
import { ESTADOS } from './store.js';
import { workflowStagesHtml } from './panel-flow.js';

describe('cronología operativa del panel', () => {
  it('renderiza los quince estados en orden con el conteo real y posición visible', () => {
    const html = workflowStagesHtml([1, 0, 2, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 1, 0]);
    expect((html.match(/<li class="workflow-stage/g) ?? [])).toHaveLength(15);
    ESTADOS.forEach((nombre, index) => {
      const posicion = String(index + 1).padStart(2, '0');
      expect(html).toContain(`data-estado="${index}"`);
      expect(html).toContain(`Etapa ${posicion} de 15: ${nombre}`);
      expect(html).toContain(`>${posicion}</span>`);
    });
    expect(html).toContain('1 sitio');
    expect(html).toContain('3 sitios');
  });

  it('identifica anulado y visita fallida como excepciones, no como progreso ordinario', () => {
    const html = workflowStagesHtml(Array(15).fill(0));
    expect(html).toContain('data-estado="13"');
    expect(html).toContain('data-estado="14"');
    expect((html.match(/is-exception/g) ?? [])).toHaveLength(2);
    expect((html.match(/Excepción · 0 sitios/g) ?? [])).toHaveLength(2);
  });
});
