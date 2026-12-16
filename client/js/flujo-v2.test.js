import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ACCIONES, ESTADOS_BASE } from './store.js';
import { PANTALLAS, ROLES } from './roles.js';

const tiposValidos = new Set(['TSS Nuevo', 'Survey', 'LVES', 'Drone']);

function leerSitios() {
  return JSON.parse(readFileSync(resolve(process.cwd(), 'data/sites.json'), 'utf8'));
}

describe('contrato del flujo v2', () => {
  it('expone una cola dinámica de revisión y las acciones de ciclo del Revisor', () => {
    const html = readFileSync(resolve(process.cwd(), 'client/revisor.html'), 'utf8');
    const flow = readFileSync(resolve(process.cwd(), 'client/js/review-flow.js'), 'utf8');
    const mobile = readFileSync(resolve(process.cwd(), 'client/js/mobile-flow.js'), 'utf8');
    expect(html).toContain('data-review-queue');
    expect(html).toContain('data-review-actions');
    expect(flow).toContain('data-review-result="observar"');
    expect(flow).toContain('data-review-workflow="observacion_cliente"');
    expect(flow).toContain('data-review-workflow="derivar_observacion_cliente"');
    expect(flow).toContain('data-review-select');
    expect(flow).not.toContain('value="revisor"');
    expect(mobile).toContain("s.estado === 7 && s.observacionDestino === 'dibujante'");
    expect(html).toContain('<th>Entregables</th>');
    expect(html).toContain('<th>Estado actual</th>');
    expect(html).not.toContain('<b>0388</b>');
  });

  it('define exactamente los 15 estados en orden', () => {
    expect(ESTADOS_BASE).toHaveLength(15);
    expect(new Set(ESTADOS_BASE.map(estado => estado.nombre)).size).toBe(15);
    expect(ESTADOS_BASE.map(estado => estado.nombre)).toEqual([
      'Asignado', 'Visita programada', 'Visitado', 'Evidencias completas', 'En dibujo',
      'Plano listo', 'En revisión', 'En corrección', 'Aprobado interno', 'Entregado',
      'Con observaciones del cliente', 'Aprobado por el cliente', 'Facturado', 'Anulado', 'Visita fallida'
    ]);
  });

  it('mantiene las acciones dentro del rango de los 15 estados', () => {
    for (const accion of ACCIONES) {
      expect(accion.desde).toBeGreaterThanOrEqual(0);
      expect(accion.desde).toBeLessThan(ESTADOS_BASE.length);
      expect(accion.hacia).toBeGreaterThanOrEqual(0);
      expect(accion.hacia).toBeLessThan(ESTADOS_BASE.length);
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
    expect(links.map(([href]) => href)).toEqual(['panel.html', 'asignacion.html', 'detalle.html', 'crear-estado.html']);
  });

  it('mantiene Crear estado fuera del dashboard y en una página independiente', () => {
    const panel = readFileSync(resolve(process.cwd(), 'client/panel.html'), 'utf8');
    const creationPage = readFileSync(resolve(process.cwd(), 'client/crear-estado.html'), 'utf8');
    expect(panel).not.toContain('id="form-estado-operativo"');
    expect(creationPage).toContain('id="form-estado-operativo"');
    expect(creationPage).toContain('data-workflow-state-list');
    expect(ROLES.jefe.grupos[0].links[3]).toEqual(['crear-estado.html', 'Crear estado', 'add']);
    expect(PANTALLAS['crear-estado.html']).toEqual(['jefe']);
  });

  it('abre Documentación y Contacto desde el logo y elimina el badge del login', () => {
    const login = readFileSync(resolve(process.cwd(), 'client/login.html'), 'utf8');
    expect(login).toContain('<details class="login-brand-menu"');
    expect(login).toContain('href="documentacion.html">Documentación</a>');
    expect(login).toContain('href="contacto.html">Contacto</a>');
    expect(login).not.toContain('15 estados · Trazabilidad total');
    expect(login).toContain('Ingeniería en terreno,<br><span>conectada de punta<br>a punta</span>');
  });

  it('mantiene el acceso de inicio cerrado de forma nativa y no lo abre por hash', () => {
    const login = readFileSync(resolve(process.cwd(), 'client/login.html'), 'utf8');
    const flow = readFileSync(resolve(process.cwd(), 'client/js/login-flow.js'), 'utf8');
    const styles = readFileSync(resolve(process.cwd(), 'client/styles/login-hero.css'), 'utf8');
    expect(login).toContain('<details class="login-access" id="acceso">');
    expect(login).not.toContain('<details class="login-access" id="acceso" open');
    expect(flow).not.toContain("window.location.hash === '#acceso'");
    expect(styles).toContain('.login-access:not([open]) > .login-menu { display: none; }');
    expect(styles).toContain('.login-brand-menu:not([open]) > .login-brand-links { display: none; }');
  });

  it('mantiene coherencia entre documentación, roles, vistas y datasets semilla', () => {
    const docs = readFileSync(resolve(process.cwd(), 'client/documentacion.html'), 'utf8');
    const readme = readFileSync(resolve(process.cwd(), 'README.md'), 'utf8');
    const dibujante = readFileSync(resolve(process.cwd(), 'client/dibujante.html'), 'utf8');
    const terreno = readFileSync(resolve(process.cwd(), 'client/terreno.html'), 'utf8');
    const publicSites = JSON.parse(readFileSync(resolve(process.cwd(), 'client/public/data/sites.json'), 'utf8'));
    const rootSites = leerSitios();

    expect(docs).toContain('<strong>4</strong><span>perfiles de trabajo</span>');
    expect(docs).not.toContain('<strong>5</strong><span>perfiles de trabajo</span>');
    expect(readme).not.toContain('cinco roles');
    expect(ROLES.revisor.descripcion).not.toContain('antes de pasar a dibujo');
    expect(dibujante).not.toContain('entrega del Jefe');
    expect(terreno).not.toContain('validación RF');
    expect(publicSites).toEqual(rootSites);
    expect(publicSites.find(site => site.id === '0412')?.cliente).toBe('WOM');
    expect(publicSites.find(site => site.id === '0388')?.estado).toBe(6);
  });

  it('ofrece acceso directo a Sitios / Mis sitios en la navegación lateral de todos los perfiles', () => {
    for (const rolKey of ['jefe', 'revisor', 'terreno', 'dibujante']) {
      const links = ROLES[rolKey].grupos.flatMap(g => g.links).map(([href]) => href);
      expect(links).toContain('detalle.html');
    }
  });

  it('simula la carga del archivo PN antes de avanzar desde Dibujante', () => {
    const flow = readFileSync(resolve(process.cwd(), 'client/js/mobile-flow.js'), 'utf8');
    const detail = readFileSync(resolve(process.cwd(), 'client/js/detalle-flow.js'), 'utf8');
    const store = readFileSync(resolve(process.cwd(), 'client/js/store.js'), 'utf8');
    expect(flow).toContain("} else if (accionId === 'plano')");
    expect(flow).toContain("abrirModalEvidencia({ tipo: 'plano', etiquetaTipo: 'Plano PN', sitio })");
    expect(flow).toContain("registrarEvidencia(id, 'plano', carga.nombre, actor, { url: carga.url, nota: carga.nota })");
    expect(flow).toContain("const r = aplicarAccion(id, accionId, actor, datos)");
    expect(flow).toContain('data-accion="subir_correccion"');
    expect(flow).toContain("accionId === 'subir_correccion'");
    expect(detail).toContain('data-upload-correction');
    expect(detail).toContain("etiquetaTipo: 'Plano PN corregido'");
    expect(store).toContain('correccionPendiente = true');
    expect(store).toContain('Debes subir el PN corregido antes de cerrar la corrección.');
  });
});
