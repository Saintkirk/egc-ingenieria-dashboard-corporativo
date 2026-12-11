import { describe, expect, it } from 'vitest';
import { pasosHtml, puedeRegistrarEvidencia } from './detalle-flow.js';

describe('progreso del detalle', () => {
  it('permite al contratista asignado registrar evidencias de terreno sin exponerlo en el login', () => {
    const site = { estado: 2, equipo: 'Contratista 1', responsable: 'Contratista 1', tipo: 'LVES' };
    expect(puedeRegistrarEvidencia('contratista', 'fotografias', site)).toBe(true);
    expect(puedeRegistrarEvidencia('contratista', 'fotografias', { ...site, equipo: 'Equipo A', responsable: 'Equipo A' })).toBe(false);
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
});
