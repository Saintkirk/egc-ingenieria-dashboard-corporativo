import { describe, expect, it } from 'vitest';
import {
  calcularAnaliticaEjecutiva, formatoCLP, renderAnaliticaEjecutivaHtml,
} from './analytics.js';

const muestraSitios = [
  {
    id: '0412', cliente: 'WOM', tipo: 'TSS Nuevo', estado: 1, equipo: 'Equipo A',
    visitaProgramada: '2026-12-18', atraso: false, montoAdjudicado: 480000,
  },
  {
    id: '0388', cliente: 'WOM', tipo: 'TSS Nuevo', estado: 12, equipo: 'Equipo A',
    visitaProgramada: '2026-12-18', atraso: false, facturacion: { monto: 550000, moneda: 'CLP' },
    evidencias: { fotografias: true, croquis: true, informe: true, plano: true, fotomontaje: true },
    dibujante: 'Dibujante 2', revision: { resultado: 'aprobado' },
  },
  {
    id: '0431', cliente: 'Entel', tipo: 'Survey', estado: 4, equipo: 'Equipo B',
    visitaProgramada: '2026-12-20', atraso: true, montoAdjudicado: 360000,
  },
  {
    id: '0420', cliente: 'Entel', tipo: 'Drone', estado: 13, equipo: 'Equipo A',
    visitaProgramada: '2026-12-22', atraso: false, montoAdjudicado: 240000,
  },
];

describe('analítica ejecutiva del panel (solo Jefe)', () => {
  it('calcula montos facturados, en cartera, SLA, mix y pico diario de visitas por equipo', () => {
    const res = calcularAnaliticaEjecutiva(muestraSitios);

    expect(res.montoFacturado).toBe(550000);
    expect(res.sitiosFacturados).toBe(1);
    expect(res.montoPorFacturar).toBe(480000 + 360000);
    expect(res.sitiosActivosCartera).toBe(2);
    expect(res.sitiosAnulados).toBe(1);
    expect(res.sitiosEvaluablesSla).toBe(3);
    expect(res.sitiosEnPlazo).toBe(2);
    expect(res.cumplimientoSla).toBe(67);

    const equipoA = res.porEquipo.find(e => e.equipo === 'Equipo A');
    expect(equipoA).toMatchObject({ total: 2, picoDiario: 2, atrasados: 0 });
    const equipoB = res.porEquipo.find(e => e.equipo === 'Equipo B');
    expect(equipoB).toMatchObject({ total: 1, picoDiario: 1, atrasados: 1 });
  });

  it('oculta completamente los montos y analítica financiera para roles distintos de Jefe', () => {
    expect(renderAnaliticaEjecutivaHtml(muestraSitios, 'revisor')).toBe('');
    expect(renderAnaliticaEjecutivaHtml(muestraSitios, 'terreno')).toBe('');
    expect(renderAnaliticaEjecutivaHtml(muestraSitios, 'dibujante')).toBe('');

    const htmlJefe = renderAnaliticaEjecutivaHtml(muestraSitios, 'jefe');
    expect(htmlJefe).toContain(formatoCLP(550000));
    expect(htmlJefe).toContain(formatoCLP(840000));
    expect(htmlJefe).toContain('Distribución por cliente');
    expect(htmlJefe).toContain('Mix por tipo de visita');
    expect(htmlJefe).toContain('Carga operativa por cuadrilla');
  });
});
