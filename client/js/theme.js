// Gestión de tema visual (claro / oscuro) con persistencia local y controles accesibles.
export const CLAVE_TEMA = 'egc-theme';

const ICONO_LUNA = '<svg class="theme-toggle__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>';
const ICONO_SOL = '<svg class="theme-toggle__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';

const normalizarTema = tema => (tema === 'dark' ? 'dark' : 'light');

export function obtenerTemaGuardado(storage = globalThis.localStorage) {
  try {
    const valor = storage?.getItem(CLAVE_TEMA);
    return valor === 'dark' || valor === 'light' ? valor : null;
  } catch {
    return null;
  }
}

export function resolverTemaInicial(storage = globalThis.localStorage) {
  return obtenerTemaGuardado(storage) ?? 'light';
}

export function obtenerTemaActual(doc = globalThis.document) {
  return normalizarTema(doc?.documentElement?.dataset?.theme ?? resolverTemaInicial());
}

const contenidoBotonTema = tema => {
  const oscuro = tema === 'dark';
  return {
    pressed: String(oscuro),
    ariaLabel: oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro',
    etiqueta: oscuro ? 'Modo claro' : 'Modo oscuro',
    icono: oscuro ? ICONO_SOL : ICONO_LUNA,
  };
};

export function themeToggleButtonHtml(tema = obtenerTemaActual()) {
  const estado = contenidoBotonTema(normalizarTema(tema));
  return `<button class="theme-toggle" type="button" data-theme-toggle aria-pressed="${estado.pressed}" aria-label="${estado.ariaLabel}" title="${estado.ariaLabel}">${estado.icono}<span class="theme-toggle__label">${estado.etiqueta}</span></button>`;
}

export function sincronizarBotonesTema(tema = obtenerTemaActual(), doc = globalThis.document) {
  if (!doc) return;
  const estado = contenidoBotonTema(normalizarTema(tema));
  doc.querySelectorAll('[data-theme-toggle]').forEach(button => {
    button.setAttribute('aria-pressed', estado.pressed);
    button.setAttribute('aria-label', estado.ariaLabel);
    button.setAttribute('title', estado.ariaLabel);
    button.innerHTML = `${estado.icono}<span class="theme-toggle__label">${estado.etiqueta}</span>`;
  });
}

export function aplicarTema(tema, { doc = globalThis.document, storage = globalThis.localStorage, persist = true } = {}) {
  const normalizado = normalizarTema(tema);
  if (doc?.documentElement) {
    doc.documentElement.dataset.theme = normalizado;
  }
  const meta = doc?.querySelector?.('meta[name="theme-color"]');
  if (meta && !doc?.body?.classList?.contains('login-body')) {
    meta.setAttribute('content', normalizado === 'dark' ? '#0b1220' : '#0C1C8C');
  }
  if (persist) {
    try {
      storage?.setItem(CLAVE_TEMA, normalizado);
    } catch {
      /* almacenamiento no disponible */
    }
  }
  sincronizarBotonesTema(normalizado, doc);
  return normalizado;
}

export function alternarTema(options = {}) {
  const actual = obtenerTemaActual(options.doc);
  return aplicarTema(actual === 'dark' ? 'light' : 'dark', options);
}

const listenersPorDocumento = new WeakSet();

export function initTheme(options = {}) {
  const doc = options.doc ?? globalThis.document;
  const storage = options.storage ?? globalThis.localStorage;
  const inicial = aplicarTema(resolverTemaInicial(storage), { doc, storage, persist: false });
  if (doc && !listenersPorDocumento.has(doc)) {
    listenersPorDocumento.add(doc);
    doc.addEventListener('click', event => {
      const boton = event.target?.closest?.('[data-theme-toggle]');
      if (!boton) return;
      alternarTema({ doc, storage, persist: true });
    });
  }
  return inicial;
}
