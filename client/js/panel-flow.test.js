import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ESTADOS } from './store.js';
import { siteDetailLinkHtml, workflowStagesHtml } from './panel-flow.js';

const panelMarkup = readFileSync(new URL('../panel.html', import.meta.url), 'utf8');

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

describe('accesibilidad y datos del panel', () => {
  it('usa botones nativos con estado accesible y evita cifras iniciales de ejemplo', () => {
    expect(panelMarkup.match(/<button class="kpi" type="button" data-group="[^"]+" aria-pressed="false">/g)).toHaveLength(6);
    expect(panelMarkup).toContain('<button class="warn" type="button" data-filter-late');
    expect(panelMarkup).toContain('aria-pressed="false">Calculando atrasos…</button>');
    expect(panelMarkup).toContain('<main class="content" aria-busy="true">');
    expect(panelMarkup).toContain('id="metric-sites">—</strong>');
    expect(panelMarkup).toContain('id="metric-states">—</strong>');
    expect(panelMarkup).toContain('id="metric-late">—</strong>');
    expect(panelMarkup).not.toMatch(/id="metric-(?:sites|states|late)">(?:24|15|2)<\/strong>/);
    expect(panelMarkup).toContain('<caption class="sr-only">');
  });

  it('genera un enlace al detalle con URL y contenido escapados', () => {
    const html = siteDetailLinkHtml({ id: 'EGC&1', nombre: 'Sitio <demo>' }, 'jefe');
    expect(html).toMatch(/^<a class="tracking-site-link" href="detalle\.html\?rol=jefe&amp;sitio=EGC%261&amp;v=/);
    expect(html).toContain('EGC&amp;1');
    expect(html).toContain('Sitio &lt;demo&gt;');
    expect(html).toContain('aria-label="Abrir detalle del sitio EGC&amp;1: Sitio &lt;demo&gt;"');
  });
});
