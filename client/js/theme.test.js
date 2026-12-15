import { describe, expect, it } from 'vitest';
import {
  CLAVE_TEMA, alternarTema, aplicarTema, initTheme,
  obtenerTemaGuardado, resolverTemaInicial, themeToggleButtonHtml,
} from './theme.js';

function crearStorage(inicial = {}) {
  const mapa = new Map(Object.entries(inicial));
  return {
    getItem: key => (mapa.has(key) ? mapa.get(key) : null),
    setItem: (key, value) => { mapa.set(key, String(value)); },
  };
}

function crearDocMock() {
  const attrs = new Map();
  let metaContent = '#0C1C8C';
  const buttonAttrs = new Map();
  const button = {
    innerHTML: '',
    setAttribute: (k, v) => buttonAttrs.set(k, v),
    getAttribute: k => buttonAttrs.get(k),
    closest: selector => (selector === '[data-theme-toggle]' ? button : null),
  };
  const listeners = new Map();
  return {
    documentElement: { dataset: {} },
    body: { classList: { contains: () => false } },
    querySelector: selector => (selector === 'meta[name="theme-color"]'
      ? { setAttribute: (_k, v) => { metaContent = v; }, get content() { return metaContent; } }
      : null),
    querySelectorAll: selector => (selector === '[data-theme-toggle]' ? [button] : []),
    addEventListener: (event, fn) => listeners.set(event, fn),
    clickToggle: () => listeners.get('click')?.({ target: button }),
    get metaContent() { return metaContent; },
    get button() { return button; },
    attrs,
  };
}

describe('modo claro y oscuro (theme.js)', () => {
  it('usa tema claro por defecto cuando no hay preferencia guardada', () => {
    const storage = crearStorage();
    expect(obtenerTemaGuardado(storage)).toBeNull();
    expect(resolverTemaInicial(storage)).toBe('light');
  });

  it('aplica, persiste y alterna el tema actualizando el botón y meta theme-color', () => {
    const storage = crearStorage();
    const doc = crearDocMock();

    expect(aplicarTema('dark', { doc, storage })).toBe('dark');
    expect(doc.documentElement.dataset.theme).toBe('dark');
    expect(storage.getItem(CLAVE_TEMA)).toBe('dark');
    expect(doc.metaContent).toBe('#0b1220');
    expect(doc.button.getAttribute('aria-pressed')).toBe('true');
    expect(doc.button.innerHTML).toContain('Modo claro');

    expect(alternarTema({ doc, storage })).toBe('light');
    expect(doc.documentElement.dataset.theme).toBe('light');
    expect(storage.getItem(CLAVE_TEMA)).toBe('light');
    expect(doc.metaContent).toBe('#0C1C8C');
    expect(doc.button.getAttribute('aria-pressed')).toBe('false');
  });

  it('inicializa desde localStorage y responde al clic en el toggle', () => {
    const storage = crearStorage({ [CLAVE_TEMA]: 'dark' });
    const doc = crearDocMock();

    expect(initTheme({ doc, storage })).toBe('dark');
    expect(doc.documentElement.dataset.theme).toBe('dark');

    doc.clickToggle();
    expect(doc.documentElement.dataset.theme).toBe('light');
    expect(storage.getItem(CLAVE_TEMA)).toBe('light');
  });

  it('genera HTML accesible para el botón de cambio de tema', () => {
    const claro = themeToggleButtonHtml('light');
    const oscuro = themeToggleButtonHtml('dark');
    expect(claro).toContain('data-theme-toggle');
    expect(claro).toContain('aria-pressed="false"');
    expect(claro).toContain('Modo oscuro');
    expect(oscuro).toContain('aria-pressed="true"');
    expect(oscuro).toContain('Modo claro');
  });
});
