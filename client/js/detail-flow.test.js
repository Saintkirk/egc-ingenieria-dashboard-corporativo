import { describe, expect, it } from 'vitest';
import { datosHtml, evidenciasHtml, googleMapsUrl, pasosHtml, puedeRegistrarEvidencia, selectorSitiosHtml } from './detalle-flow.js';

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

  it('muestra facturación solo al Jefe y expone motivos de excepción, ronda, canal y Google Maps', () => {
    const sitio = {
      id: '0388', nombre: 'Lomas Norte', cliente: 'WOM', nemonico: '0388', alternativa: 'A', intento: 1,
      tipo: 'TSS Nuevo', comuna: 'Quilicura · Metropolitana', plazo: '14-12-2026', equipo: 'Equipo A',
      dibujante: 'Dibujante 2', estado: 12, latitud: -33.3662, longitud: -70.7351,
      rondaRevision: 2, revision: { resultado: 'aprobado', fecha: '15-12', ronda: 2 },
      entregaNumero: 2, canalEntrega: 'correo',
      facturacion: { monto: 520000, moneda: 'CLP' },
      motivoVisitaFallida: 'Acceso cerrado por propietario',
      evidencias: { fotografias: true, croquis: true, informe: true, plano: true, fotomontaje: true },
    };

    expect(googleMapsUrl(sitio)).toContain('google.com/maps?q=-33.36620%2C-70.73510');

    const htmlJefe = datosHtml('jefe', sitio);
    expect(htmlJefe).toContain('Facturación cerrada (por visita fallida):');
    expect(htmlJefe).toContain('520.000');
    expect(htmlJefe).toContain('Ronda #2');
    expect(htmlJefe).toContain('Entrega #2');
    expect(htmlJefe).toContain('Correo electrónico');
    expect(htmlJefe).toContain('Acceso cerrado por propietario');
    expect(htmlJefe).toContain('Abrir en Google Maps');

    const htmlNormal = datosHtml('jefe', { ...sitio, motivoVisitaFallida: undefined });
    expect(htmlNormal).toContain('Facturación cerrada:');
    expect(htmlNormal).not.toContain('por visita fallida');

    const htmlRevisor = datosHtml('revisor', sitio);
    expect(htmlRevisor).not.toContain('Facturación cerrada');
    expect(htmlRevisor).not.toContain('520.000');
    expect(htmlRevisor).toContain('Ronda #2');
  });

  it('renderiza el selector interactivo con todos los sitios accesibles y marca el sitio activo', () => {
    const lista = [
      { id: '0412', nombre: 'Cerro Alegre', cliente: 'WOM', tipo: 'TSS Nuevo', comuna: 'Valparaíso', estado: 1, atraso: false },
      { id: '0431', nombre: 'Valle Sur', cliente: 'Entel', tipo: 'Survey', comuna: 'Maipú', estado: 4, atraso: false },
    ];
    const html = selectorSitiosHtml(lista, '0431');
    expect(html).toContain('Sitios disponibles (2)');
    expect(html).toContain('data-pick-site="0412"');
    expect(html).toContain('data-pick-site="0431"');
    expect(html).toContain('class="site-picker-card is-active" data-pick-site="0431" aria-pressed="true"');
    expect(html).toContain('data-site-picker-search');
  });
});
