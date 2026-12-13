import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const navSource = readFileSync(new URL('./navigation.js', import.meta.url), 'utf8');
const themeCss = readFileSync(new URL('../styles/theme-modes.css', import.meta.url), 'utf8');

describe('navegación lateral diferenciada y cierre de sesión visible', () => {
  it('renderiza enlaces laterales con contenedor de ícono, etiqueta y flecha de acción', () => {
    expect(navSource).toContain('class="nav-link-icon"');
    expect(navSource).toContain('class="nav-link-text"');
    expect(navSource).toContain('nav-link-arrow');
  });

  it('incluye botón Cerrar sesión junto al perfil activo y usa la clase unificada logout-btn', () => {
    expect(navSource).toContain("logoutButtonHtml('Cerrar sesión', 'logout-btn--sidebar')");
    expect(navSource).toContain("logoutButtonHtml('Salir', 'user-exit')");
    expect(navSource).toContain("logoutButtonHtml('Salir', 'logout-btn--inline')");
  });

  it('define tonos diferenciados por sección y colores rojo claro / rojo burdeo para cierre de sesión', () => {
    for (const route of ['panel.html', 'asignacion.html', 'detalle.html', 'crear-estado.html', 'revisor.html', 'terreno.html', 'dibujante.html']) {
      expect(themeCss).toContain(`[data-route="${route}"]`);
    }
    expect(themeCss).toContain('.logout-btn');
    expect(themeCss).toContain(':root[data-theme="dark"] .logout-btn');
  });
});
