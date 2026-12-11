import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROLES } from './roles.js';
import { initLoginFlow, perfilesLoginHtml, ROLES_DISPONIBLES_LOGIN } from './login-flow.js';

afterEach(() => vi.unstubAllGlobals());

describe('carrusel del login', () => {
  it('reanuda y conserva la secuencia al volver desde la caché del navegador', () => {
    const photos = Array.from({ length: 4 }, (_, index) => {
      const classes = new Set(index === 0 ? ['is-active'] : []);
      return {
        classList: {
          contains: name => classes.has(name),
          add: name => classes.add(name),
          remove: name => classes.delete(name),
        },
      };
    });
    const listeners = new Map();
    const callbacks = new Map();
    let nextTimerId = 0;
    const windowMock = {
      addEventListener: (name, callback) => listeners.set(`window:${name}`, callback),
      setInterval: vi.fn(callback => {
        const id = ++nextTimerId;
        callbacks.set(id, callback);
        return id;
      }),
      clearInterval: vi.fn(id => callbacks.delete(id)),
    };
    const documentMock = {
      hidden: false,
      addEventListener: (name, callback) => listeners.set(`document:${name}`, callback),
      querySelectorAll: () => photos,
      querySelector: () => null,
    };

    vi.stubGlobal('window', windowMock);
    vi.stubGlobal('document', documentMock);
    vi.stubGlobal('getComputedStyle', () => ({ backgroundImage: 'url("https://example.test/photo.jpg")' }));
    vi.stubGlobal('Image', class { set src(_value) {} });

    initLoginFlow();
    expect(windowMock.setInterval).toHaveBeenCalledTimes(1);
    callbacks.get(1)();
    expect(photos.map(photo => photo.classList.contains('is-active'))).toEqual([false, true, false, false]);

    listeners.get('window:pagehide')();
    expect(windowMock.clearInterval).toHaveBeenCalledWith(1);
    listeners.get('window:pageshow')();
    expect(windowMock.setInterval).toHaveBeenCalledTimes(2);
    callbacks.get(2)();
    expect(photos.map(photo => photo.classList.contains('is-active'))).toEqual([false, false, true, false]);

    documentMock.hidden = true;
    listeners.get('document:visibilitychange')();
    expect(windowMock.clearInterval).toHaveBeenLastCalledWith(2);
    documentMock.hidden = false;
    listeners.get('document:visibilitychange')();
    expect(windowMock.setInterval).toHaveBeenCalledTimes(3);
  });

  it('mantiene el acceso cerrado al cargar incluso con el hash #acceso', () => {
    const acceso = { open: false, contains: () => true, querySelector: () => null };
    const container = { innerHTML: '', addEventListener: vi.fn() };
    const form = { hidden: true, querySelector: () => null, addEventListener: vi.fn() };
    vi.stubGlobal('window', { location: { hash: '#acceso' } });
    vi.stubGlobal('document', {
      querySelectorAll: () => [],
      querySelector: selector => selector === '.login-access' ? acceso : selector === '[data-login-profiles]' ? container : selector === '[data-login-form]' ? form : null,
      addEventListener: vi.fn(),
    });

    initLoginFlow();

    expect(acceso.open).toBe(false);
    expect(container.innerHTML).toContain('data-select-role="jefe"');
  });
});

describe('perfiles del inicio de sesión', () => {
  it('omite Contratista del selector sin eliminar su rol del sistema', () => {
    const html = perfilesLoginHtml();

    expect(ROLES_DISPONIBLES_LOGIN).toEqual(['jefe', 'revisor', 'terreno', 'dibujante']);
    expect(html).not.toContain('data-select-role="contratista"');
    expect(html).not.toContain('Contratista');
    ['jefe', 'revisor', 'terreno', 'dibujante'].forEach(rol => {
      expect(html).toContain(`data-select-role="${rol}"`);
    });
    expect(ROLES.contratista).toBeDefined();
  });
});
