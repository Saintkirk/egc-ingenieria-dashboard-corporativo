import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ACCIONES, ESTADOS } from './store.js';
import { ROLES } from './roles.js';

const tiposValidos = new Set(['TSS Nuevo', 'Survey', 'LVES', 'Drone']);

function leerSitios() {
  return JSON.parse(readFileSync(resolve(process.cwd(), 'data/sites.json'), 'utf8'));
}

describe('contrato del flujo v2', () => {
  it('expone comentario editable del revisor con límite de 200 caracteres', () => {
    const html = readFileSync(resolve(process.cwd(), 'client/revisor.html'), 'utf8');
    expect(html).toContain('id="comentario-revision"');
    expect(html).toContain('maxlength="200"');
    expect(html).toContain('data-review-result="observar"');
    expect(html).toContain('<th>Entregables</th>');
    expect(html).toContain('<th>Estado actual</th>');
    expect(html).not.toContain('<th>Completitud</th>');
    expect(html).not.toContain('class="btn g" href="#resultado-revision"');
  });

  it('define exactamente los 15 estados en orden', () => {
    expect(ESTADOS).toHaveLength(15);
    expect(new Set(ESTADOS).size).toBe(15);
    expect(ESTADOS).toEqual([
      'Recibido', 'Visita programada', 'Visitado', 'Evidencias completas', 'En dibujo',
      'Plano listo', 'En revisión', 'En corrección', 'Aprobado interno', 'Entregado',
      'Con observaciones del cliente', 'Aprobado por el cliente', 'Facturado', 'Anulado', 'Visita fallida'
    ]);
  });

  it('mantiene las acciones dentro del rango de los 15 estados', () => {
    for (const accion of ACCIONES) {
      expect(accion.desde).toBeGreaterThanOrEqual(0);
      expect(accion.desde).toBeLessThan(ESTADOS.length);
      expect(accion.hacia).toBeGreaterThanOrEqual(0);
      expect(accion.hacia).toBeLessThan(ESTADOS.length);
      expect(accion.roles.length).toBeGreaterThan(0);
    }
  });

  it('usa solo tipos de visita v2 en todos los sitios semilla', () => {
    const sitios = leerSitios();
    expect(sitios).toHaveLength(5);
    expect(sitios.every(site => tiposValidos.has(site.tipo))).toBe(true);
    expect(new Set(sitios.map(site => site.tipo))).toEqual(tiposValidos);
  });

  it('no muestra el calendario V2 obsoleto en el menú del jefe', () => {
    const links = ROLES.jefe.grupos.flatMap(group => group.links);
    expect(links.some(([, label]) => label === 'Calendario · V2')).toBe(false);
    expect(links.map(([href]) => href)).toEqual(['panel.html', 'asignacion.html', 'detalle.html']);
  });

  it('simula la carga del archivo PN antes de avanzar desde Dibujante', () => {
    const flow = readFileSync(resolve(process.cwd(), 'client/js/mobile-flow.js'), 'utf8');
    expect(flow).toContain("if (accion === 'plano')");
    expect(flow).toContain("selector.accept = '.dwg,.pdf");
    expect(flow).toContain("registrarEvidencia(id, 'plano', archivo.name, rol)");
    expect(flow).toContain("aplicarAccion(id, accion, rol)");
  });
});
