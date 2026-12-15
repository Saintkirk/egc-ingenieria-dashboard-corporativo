import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ESTADOS } from './store.js';
import {
  coincideBusquedaSitio, coincideFiltroCliente, coincideFiltroEquipo,
  coincideFiltroPlazo, fechaPlazoISO,
  indiceBusquedaSitio, parsearFechaPlazo,
  siteDetailLinkHtml, workflowStagesHtml,
} from './panel-flow.js';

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

describe('filtro de plazo del panel', () => {
  const hoy = new Date(2026, 10, 26); // Jueves 26-11-2026

  it('mantiene Todos como opción inicial del selector de plazo', () => {
    expect(panelMarkup).toMatch(/id="filtro-plazo"[^>]*>\s*<option value="todos">Todos<\/option>/);
    expect(panelMarkup).toContain('<option value="semana">Esta semana</option>');
    expect(panelMarkup).toContain('<option value="mes">Este mes</option>');
    expect(panelMarkup).toContain('<option value="proximos7">Próximos 7 días</option>');
    expect(panelMarkup).toContain('<option value="vencidos">Vencidos</option>');
  });

  it('normaliza fechas DD-MM-YYYY e ISO y descarta fechas inválidas', () => {
    expect(fechaPlazoISO('28-11-2026')).toBe('2026-11-28');
    expect(fechaPlazoISO('2026-12-02')).toBe('2026-12-02');
    expect(parsearFechaPlazo('31-02-2026')).toBeNull();
    expect(fechaPlazoISO('sin-fecha')).toBe('');
  });

  it('filtra correctamente por esta semana, este mes, próximos 7 días y vencidos', () => {
    expect(coincideFiltroPlazo('28-11-2026', 'todos', hoy)).toBe(true);
    expect(coincideFiltroPlazo('28-11-2026', 'semana', hoy)).toBe(true);
    expect(coincideFiltroPlazo('02-12-2026', 'semana', hoy)).toBe(false);
    expect(coincideFiltroPlazo('30-11-2026', 'mes', hoy)).toBe(true);
    expect(coincideFiltroPlazo('02-12-2026', 'mes', hoy)).toBe(false);
    expect(coincideFiltroPlazo('02-12-2026', 'proximos7', hoy)).toBe(true);
    expect(coincideFiltroPlazo('24-11-2026', 'proximos7', hoy)).toBe(false);
    expect(coincideFiltroPlazo('24-11-2026', 'vencidos', hoy)).toBe(true);
    expect(coincideFiltroPlazo('30-11-2026', 'vencidos', hoy)).toBe(false);
    expect(coincideFiltroPlazo('30-11-2026', 'vencidos', hoy, { atraso: true })).toBe(true);
  });
});

describe('buscador rápido del panel', () => {
  const sitio = {
    id: '0412',
    nemonico: 'VALPO-0412',
    nombre: 'Cerro Alegre',
    comuna: 'Valparaíso · Valparaíso',
    cliente: 'WOM',
    tipo: 'TSS Nuevo',
    equipo: 'Equipo A',
    responsable: 'Equipo A',
    alternativa: 'A',
  };

  it('incluye el campo de búsqueda accesible en panel.html', () => {
    expect(panelMarkup).toContain('id="filtro-busqueda"');
    expect(panelMarkup).toContain('type="search"');
  });

  it('busca por código, nemónico, nombre, comuna o múltiples términos ignorando tildes y mayúsculas', () => {
    const indice = indiceBusquedaSitio(sitio);
    expect(coincideBusquedaSitio(indice, '')).toBe(true);
    expect(coincideBusquedaSitio(indice, '0412')).toBe(true);
    expect(coincideBusquedaSitio(indice, 'valparaiso')).toBe(true);
    expect(coincideBusquedaSitio(indice, 'wom cerro')).toBe(true);
    expect(coincideBusquedaSitio(indice, 'VALPO-0412')).toBe(true);
    expect(coincideBusquedaSitio(indice, 'entel valparaiso')).toBe(false);
    expect(coincideBusquedaSitio(indice, 'calama')).toBe(false);
  });
});

describe('filtros exactos de equipo/responsable y cliente', () => {
  const lomas = { equipo: 'Equipo A', responsable: 'Revisor', cliente: 'WOM' };
  const valle = { equipo: 'Equipo B', responsable: 'Dibujante 2', cliente: 'Entel' };
  const cerro = { equipo: 'Equipo A', responsable: 'Equipo A', cliente: 'WOM' };

  it('distingue entre cuadrilla asignada y responsable actual sin falsos positivos', () => {
    expect(coincideFiltroEquipo(lomas, 'equipo:Equipo A')).toBe(true);
    expect(coincideFiltroEquipo(lomas, 'responsable:Equipo A')).toBe(false);
    expect(coincideFiltroEquipo(lomas, 'responsable:Revisor')).toBe(true);

    expect(coincideFiltroEquipo(cerro, 'equipo:Equipo A')).toBe(true);
    expect(coincideFiltroEquipo(cerro, 'responsable:Equipo A')).toBe(true);

    expect(coincideFiltroEquipo(valle, 'equipo:Equipo B')).toBe(true);
    expect(coincideFiltroEquipo(valle, 'responsable:Equipo B')).toBe(false);
    expect(coincideFiltroEquipo(valle, 'responsable:Dibujante 2')).toBe(true);
  });

  it('filtra por cliente exacto sin depender del texto completo de la fila', () => {
    expect(coincideFiltroCliente(lomas.cliente, 'Entel y WOM')).toBe(true);
    expect(coincideFiltroCliente(lomas.cliente, 'WOM')).toBe(true);
    expect(coincideFiltroCliente(lomas.cliente, 'Entel')).toBe(false);
    expect(coincideFiltroCliente(valle.cliente, 'Entel')).toBe(true);
  });
});
