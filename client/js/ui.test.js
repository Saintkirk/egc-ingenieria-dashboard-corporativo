import { describe, expect, it } from 'vitest';
import { ESTADOS } from './store.js';
import { chip } from './ui.js';

describe('chip del estado operativo', () => {
  it('muestra para los quince estados su posición en el flujo y el nombre canónico', () => {
    ESTADOS.forEach((nombre, index) => {
      const posicion = String(index + 1).padStart(2, '0');
      const html = chip(index);
      expect(html).toContain(`data-estado="${index}"`);
      expect(html).toContain(`${posicion}<span> / ${ESTADOS.length}</span>`);
      expect(html).toContain(nombre);
      expect(html).toContain(`aria-label="Estado ${posicion} de ${ESTADOS.length}: ${nombre}"`);
    });
  });

  it('expresa el atraso como texto además del color', () => {
    const html = chip(8, { atraso: true });
    expect(html).toContain('status-chip--late');
    expect(html).toContain('>Atraso</span>');
    expect(html).toContain('· Con atraso');
  });

  it('degrada un índice inválido a una etiqueta comprensible', () => {
    expect(chip(99)).toContain('Estado desconocido');
  });
});
