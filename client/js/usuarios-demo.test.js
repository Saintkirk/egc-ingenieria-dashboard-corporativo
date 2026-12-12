import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aplicarAccion, esPropio, listarSitios, motivoBloqueo, accionSiguiente, registrarEvidencia, registrarSitio, reiniciarDemo } from './store.js';
import { DIBUJANTES, EQUIPOS, resolverUsuario, usuarioPorDefecto, usuariosDelRol } from '../../shared/demo-users.ts';

const storage = new Map();
beforeEach(() => {
  storage.clear();
  vi.stubGlobal('localStorage', {
    getItem: key => storage.has(key) ? storage.get(key) : null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: key => storage.delete(key),
  });
  reiniciarDemo();
});
afterEach(() => vi.unstubAllGlobals());

const sitio = id => listarSitios().find(item => item.id === id);

describe('catálogo de usuarios de la demo', () => {
  it('tiene más de un equipo de terreno y más de un dibujante', () => {
    expect(EQUIPOS).toEqual(['Equipo A', 'Equipo B']);
    expect(usuariosDelRol('terreno').map(usuario => usuario.equipo)).toEqual(['Equipo A', 'Equipo B']);
    expect(DIBUJANTES).toEqual(['Dibujante 1', 'Dibujante 2']);
  });

  it('resuelve un rol a su usuario por defecto para no romper llamadas antiguas', () => {
    expect(resolverUsuario('terreno')).toMatchObject({ id: 'terreno-a', equipo: 'Equipo A' });
    expect(resolverUsuario('terreno-b')).toMatchObject({ rol: 'terreno', equipo: 'Equipo B' });
    expect(resolverUsuario({ id: 'dibujante-1' })).toMatchObject({ nombre: 'Dibujante 1' });
    expect(usuarioPorDefecto('contratista')).toBeNull();
    expect(resolverUsuario('desconocido')).toBeNull();
  });
});

describe('propiedad de los sitios por usuario', () => {
  it('cada equipo de terreno ve solo los sitios de su equipo', () => {
    expect(sitio('0431').equipo).toBe('Equipo B');
    expect(esPropio('terreno-b', sitio('0431'))).toBe(true);
    expect(esPropio('terreno-a', sitio('0431'))).toBe(false);
    expect(esPropio('terreno-b', sitio('0377'))).toBe(false);
    expect(esPropio('jefe', sitio('0431'))).toBe(true);
    expect(esPropio('revisor', sitio('0431'))).toBe(true);
  });

  it('Equipo B registra su visita y Equipo A queda bloqueado en ese sitio', () => {
    registrarSitio({ id: '0501', nombre: 'Cerro Norte', cliente: 'Entel', nemonico: '0501', alternativa: 'A', intento: 1, tipo: 'LVES', comuna: 'Renca · Metropolitana', equipo: 'Equipo B', plazo: '2026-12-20' });
    expect(aplicarAccion('0501', 'programar', 'jefe')).toMatchObject({ ok: true });
    const visita = accionSiguiente(sitio('0501'));
    expect(motivoBloqueo('terreno-a', sitio('0501'), visita)).toBe('El sitio pertenece a Equipo B, no a Equipo A.');
    expect(aplicarAccion('0501', 'visita', 'terreno-a')).toMatchObject({ ok: false });
    expect(aplicarAccion('0501', 'visita', 'terreno-b')).toMatchObject({ ok: true, sitio: { estado: 2 } });
    expect(registrarEvidencia('0501', 'fotografias', 'fotos', 'terreno-a')).toMatchObject({ ok: false });
    expect(registrarEvidencia('0501', 'fotografias', 'fotos', 'terreno-b')).toMatchObject({ ok: true });
    expect(sitio('0501').historial.at(-1).texto).toBe('Equipo B registró la visita');
  });

  it('rechaza un equipo que no existe en el catálogo', () => {
    expect(() => registrarSitio({ id: '0502', nombre: 'X', cliente: 'WOM', nemonico: '0502', alternativa: 'A', intento: 1, tipo: 'LVES', comuna: 'X', equipo: 'Equipo Z', plazo: '2026-12-20' })).toThrow('Equipo no válido');
  });
});

describe('asignación de dibujante', () => {
  const llevarAEvidenciasCompletas = () => {
    aplicarAccion('0412', 'visita', 'terreno-a');
    for (const tipo of ['fotografias', 'croquis', 'informe']) registrarEvidencia('0412', tipo, tipo, 'terreno-a');
    expect(aplicarAccion('0412', 'informe', 'terreno-a')).toMatchObject({ ok: true, sitio: { estado: 3 } });
  };

  it('exige elegir un dibujante del catálogo', () => {
    llevarAEvidenciasCompletas();
    expect(aplicarAccion('0412', 'dibujante', 'jefe')).toMatchObject({ ok: false, error: expect.stringContaining('dibujante') });
    expect(aplicarAccion('0412', 'dibujante', 'jefe', { dibujante: 'Dibujante 9' })).toMatchObject({ ok: false });
    expect(sitio('0412').estado).toBe(3);
  });

  it('el sitio queda en la bandeja del dibujante elegido y no en la del otro', () => {
    llevarAEvidenciasCompletas();
    expect(aplicarAccion('0412', 'dibujante', 'jefe', { dibujante: 'Dibujante 1' })).toMatchObject({ ok: true, sitio: { estado: 4, dibujante: 'Dibujante 1', responsable: 'Dibujante 1' } });
    expect(sitio('0412').historial.at(-1).texto).toBe('Jefe asignó a Dibujante 1');
    expect(esPropio('dibujante-1', sitio('0412'))).toBe(true);
    expect(esPropio('dibujante-2', sitio('0412'))).toBe(false);
    expect(aplicarAccion('0412', 'plano', 'dibujante-2')).toMatchObject({ ok: false, error: 'El sitio no está asignado a ti.' });
    expect(aplicarAccion('0412', 'plano', 'dibujante-1')).toMatchObject({ ok: true, sitio: { estado: 5 } });
  });
});
