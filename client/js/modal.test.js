import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sugerenciaArchivoEvidencia, sugerenciaUrlEvidencia } from './modal.js';

describe('modales corporativos sin diálogos nativos del navegador', () => {
  it('elimina window.prompt, window.alert y window.confirm de todos los flujos de cliente', () => {
    const dir = new URL('./', import.meta.url);
    const files = readdirSync(dir).filter(name => name.endsWith('.js') && !name.endsWith('.test.js'));
    for (const file of files) {
      const content = readFileSync(new URL(file, dir), 'utf8');
      expect(content, `${file} no debe usar window.prompt`).not.toContain('window.prompt');
      expect(content, `${file} no debe usar window.alert`).not.toContain('window.alert');
      expect(content, `${file} no debe usar window.confirm`).not.toContain('window.confirm');
    }
  });

  it('genera sugerencias de archivo y enlace Drive según tipo de evidencia y sitio', () => {
    expect(sugerenciaArchivoEvidencia('informe', '0412')).toBe('informe-0412-v1.xlsx');
    expect(sugerenciaArchivoEvidencia('plano', '0431')).toBe('plano-0431-v1.dwg');
    expect(sugerenciaArchivoEvidencia('fotografias', '0377')).toBe('fotografias-0377-v1.zip');
    expect(sugerenciaUrlEvidencia('croquis', '0412')).toContain('drive.google.com/drive/folders/egc-0412-croquis');
  });
});
