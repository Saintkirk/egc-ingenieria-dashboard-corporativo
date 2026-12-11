import { describe, expect, it } from 'vitest';
import { buildIssueUrl } from './contact-form.js';

describe('buildIssueUrl', () => {
  it('prepara el título y el detalle en un borrador del repositorio correcto', () => {
    const url = new URL(buildIssueUrl({
      category: 'Mejora',
      title: 'Añadir filtro de estado',
      description: 'Sería útil filtrar sitios por estado desde el panel.',
    }));

    expect(url.origin).toBe('https://github.com');
    expect(url.pathname).toBe('/Saintkirk/egc-ingenieria-dashboard-corporativo/issues/new');
    expect(url.searchParams.get('title')).toBe('[Mejora] Añadir filtro de estado');
    expect(url.searchParams.get('body')).toContain('filtrar sitios por estado');
    expect(url.searchParams.get('body')).toContain('No incluyas datos personales');
  });

  it('codifica acentos y caracteres reservados sin cambiar el destino', () => {
    const url = new URL(buildIssueUrl({
      category: 'Consulta',
      title: '¿Cómo revisar?',
      description: 'La página carga “bien” & quiero consultar.',
    }));

    expect(url.hostname).toBe('github.com');
    expect(url.searchParams.get('title')).toBe('[Consulta] ¿Cómo revisar?');
    expect(url.searchParams.get('body')).toContain('“bien” & quiero consultar.');
  });
});
