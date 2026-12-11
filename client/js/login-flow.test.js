import { afterEach, describe, expect, it, vi } from 'vitest';
import { initLoginFlow } from './login-flow.js';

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
});
