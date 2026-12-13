import { describe, expect, it } from 'vitest';
import { evidenciasHtml, pasosHtml, puedeRegistrarEvidencia } from './detalle-flow.js';

describe('progreso del detalle', () => {
  it('permite al equipo de terreno asignado a Pampa Alta completar evidencias', () => {
    const site = { estado: 2, equipo: 'Equipo A', responsable: 'Equipo A', tipo: 'LVES' };
    expect(puedeRegistrarEvidencia('terreno', 'fotografias', site)).toBe(true);
    expect(puedeRegistrarEvidencia('contratista', 'fotografias', site)).toBe(false);
  });

  it('numera las quince etapas y marca como actual la posición operativa', () => {
    const html = pasosHtml({ estado: 6, historial: [{ estado: 0 }, { estado: 1 }, { estado: 2 }, { estado: 3 }, { estado: 6 }] });
    expect((html.match(/role="listitem"/g) ?? [])).toHaveLength(15);
    expect(html).toContain('Etapa 07 de 15: En revisión');
    expect(html).toContain('aria-current="step"');
    expect(html).toContain('>07</i><b>En revisión</b>');
    expect(html).not.toContain('class="done" data-step="5"');
    expect(html).not.toContain('class="done" data-step="6"');
  });

  it('no marca etapas no recorridas como completas al cancelar una asignación', () => {
    const html = pasosHtml({ estado: 13, historial: [{ estado: 0 }, { estado: 13 }] });
    expect(html).toContain('class="done" role="listitem" data-step="1"');
    expect(html).toContain('data-step="14" aria-label="Etapa 14 de 15: Anulado" aria-current="step"');
    expect(html).not.toContain('class="done" data-step="2"');
  });

  it('conserva hitos de corrección y regreso a revisión en el historial', () => {
    const html = pasosHtml({ estado: 6, historial: [{ estado: 6 }, { estado: 7 }, { estado: 6 }] });
    expect(html).toContain('class="done" role="listitem" data-step="8"');
    expect(html).toContain('data-step="7" aria-label="Etapa 07 de 15: En revisión" aria-current="step"');
  });

  it('no adelanta el progreso por registros históricos posteriores al estado actual', () => {
    const html = pasosHtml({ estado: 3, historial: [{ estado: 0 }, { estado: 1 }, { estado: 2 }, { estado: 3 }, { estado: 6 }] });
    expect(html).toContain('data-step="4" aria-label="Etapa 04 de 15: Evidencias completas" aria-current="step"');
    expect(html).not.toContain('class="done" role="listitem" data-step="7"');
  });

  it('muestra Plano PN pendiente con botón Registrar en Survey y TSS Nuevo, y lo omite en LVES/Drone', () => {
    const survey = {
      id: '0431', cliente: 'Entel', tipo: 'Survey', estado: 4,
      dibujante: 'Dibujante 2', evidencias: { fotografias: true, croquis: true, informe: true, plano: false },
    };
    const htmlSurvey = evidenciasHtml('dibujante', survey);
    expect(htmlSurvey).toContain('Plano PN');
    expect(htmlSurvey).toContain('data-evidencia="plano"');

    const lves = {
      id: '0377', cliente: 'WOM', tipo: 'LVES', estado: 2,
      equipo: 'Equipo A', evidencias: {},
    };
    const htmlLves = evidenciasHtml('terreno', lves);
    expect(htmlLves).not.toContain('Plano PN');
    expect(htmlLves).toContain('data-evidencia="fotografias"');
  });
});
