import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generarCsvReporte, nombreArchivoReporteCsv } from './export-report.js';

const panelHtml = readFileSync(new URL('../panel.html', import.meta.url), 'utf8');

const muestra = [
  {
    id: '0412',
    nemonico: 'VALPO-0412',
    alternativa: 'A',
    intento: 1,
    nombre: 'Cerro Alegre',
    cliente: 'WOM',
    tipo: 'TSS Nuevo',
    comuna: 'Valparaíso · Valparaíso',
    estado: 1,
    responsable: 'Equipo A',
    equipo: 'Equipo A',
    dibujante: null,
    visitaProgramada: '2026-12-18',
    plazo: '18-12-2026',
    atraso: false,
    montoAdjudicado: 480000,
  },
  {
    id: '0388',
    nemonico: '0388',
    alternativa: 'A',
    intento: 1,
    nombre: '=FORMULA("peligrosa")',
    cliente: 'WOM',
    tipo: 'TSS Nuevo',
    comuna: 'Quilicura · Metropolitana',
    estado: 12,
    responsable: 'Jefe de área',
    equipo: 'Equipo A',
    dibujante: 'Dibujante 2',
    visitaProgramada: '2026-12-16',
    plazo: '14-12-2026',
    atraso: false,
    facturacion: { monto: 550000, moneda: 'CLP' },
  },
];

describe('exportación de reportes operativos (CSV / PDF)', () => {
  it('incluye botones Exportar CSV e Imprimir / PDF en el panel', () => {
    expect(panelHtml).toContain('data-export-csv');
    expect(panelHtml).toContain('data-export-print');
  });

  it('genera nombre fechado YYYY-MM-DD', () => {
    expect(nombreArchivoReporteCsv(new Date(2026, 11, 15))).toBe('egc-reporte-sitios-2026-12-15.csv');
  });

  it('genera CSV UTF-8 con BOM y separador Excel, incluye montos solo para Jefe y neutraliza fórmulas', () => {
    const csvJefe = generarCsvReporte(muestra, { rol: 'jefe' });
    expect(csvJefe.startsWith('\uFEFF')).toBe(true);
    expect(csvJefe).toContain('"Monto referencia (CLP)";"Monto facturado (CLP)"');
    expect(csvJefe).toContain('480000;0');
    expect(csvJefe).toContain('550000;550000');
    expect(csvJefe).toContain('"\'=FORMULA(""peligrosa"")"');

    const csvRevisor = generarCsvReporte(muestra, { rol: 'revisor' });
    expect(csvRevisor).not.toContain('Monto referencia');
    expect(csvRevisor).not.toContain('Monto facturado');
    expect(csvRevisor).not.toContain('480000');
    expect(csvRevisor).not.toContain('550000');
  });
});
