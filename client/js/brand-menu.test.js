import { afterEach, describe, expect, it, vi } from 'vitest';
import { initBrandMenu } from './brand-menu.js';

const documentAnterior = globalThis.document;
afterEach(() => {
  if (documentAnterior === undefined) delete globalThis.document;
  else globalThis.document = documentAnterior;
});

function prepararMenu() {
  const listeners = {};
  const summary = { focus: vi.fn() };
  const menu = {
    open: true,
    contains: vi.fn(target => target?.insideMenu === true),
    querySelector: vi.fn(() => summary)
  };
  globalThis.document = {
    querySelector: vi.fn(() => menu),
    addEventListener: vi.fn((type, handler) => { listeners[type] = handler; })
  };
  initBrandMenu();
  return { listeners, menu, summary };
}

describe('initBrandMenu', () => {
  it('closes on an outside click but leaves the menu open for clicks inside', () => {
    const { listeners, menu } = prepararMenu();
    listeners.click({ target: { insideMenu: true } });
    expect(menu.open).toBe(true);
    listeners.click({ target: { insideMenu: false } });
    expect(menu.open).toBe(false);
  });

  it('closes with Escape and restores focus to the summary', () => {
    const { listeners, menu, summary } = prepararMenu();
    listeners.keydown({ key: 'Enter' });
    expect(menu.open).toBe(true);
    listeners.keydown({ key: 'Escape' });
    expect(menu.open).toBe(false);
    expect(summary.focus).toHaveBeenCalledOnce();
  });

  it('does nothing when the page has no brand menu', () => {
    globalThis.document = { querySelector: vi.fn(() => null), addEventListener: vi.fn() };
    expect(() => initBrandMenu()).not.toThrow();
    expect(document.addEventListener).not.toHaveBeenCalled();
  });
});
