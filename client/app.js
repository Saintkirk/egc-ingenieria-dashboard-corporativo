import { initDesktopNav, initMobileNav, enhanceResponsiveTables } from './js/navigation.js';
import { initPanelFlow } from './js/panel-flow.js';
import { initStateCreationFlow } from './js/state-creation-flow.js';
import { initReviewFlow } from './js/review-flow.js';
import { initAsignacionFlow } from './js/asignacion-flow.js';
import { initDetalleFlow } from './js/detalle-flow.js';
import { initTerrenoFlow, initDibujanteFlow } from './js/mobile-flow.js';
import { initLoginFlow } from './js/login-flow.js';
import { initBrandMenu } from './js/brand-menu.js';
import { initTheme } from './js/theme.js';
import { resolverSesion, ROLES, urlPara } from './js/roles.js';
import { mostrarAccesoDenegado } from './js/ui.js';
import { hidratarDesdeApi } from './js/store.js';
import { initSectionMotion } from './js/section-motion.js';
import { initMapFlow } from './js/map-flow.js';

const currentRoute = location.pathname.split('/').pop() || 'index.html';

initTheme();
initBrandMenu();

// 0. Sesión simulada y control de acceso por pantalla (equivale al 403 del backend)
const sesion = resolverSesion(currentRoute);

if (currentRoute === 'login.html') initLoginFlow();

// La demo intenta primero la persistencia real; si GitHub Pages no tiene servidor,
// conserva el respaldo estático local explícitamente como modo sin conexión.
await hidratarDesdeApi();

// 1. Capa de interfaz global (el menú depende del rol)
initDesktopNav(currentRoute, sesion.rol, sesion.usuario);
initMobileNav(currentRoute, sesion.rol, sesion.usuario);

// 2. Capa de flujos por vista
const ROUTE_HANDLERS = {
  'panel.html': initPanelFlow,
  'crear-estado.html': initStateCreationFlow,
  'revisor.html': initReviewFlow,
  'asignacion.html': initAsignacionFlow,
  'detalle.html': initDetalleFlow,
  'terreno.html': initTerrenoFlow,
  'dibujante.html': initDibujanteFlow
};

if (sesion.permitido) {
  ROUTE_HANDLERS[currentRoute]?.(sesion.rol, sesion.usuario);
  if (currentRoute === 'panel.html' && sesion.rol === 'jefe') void initMapFlow();
} else {
  const rol = ROLES[sesion.rol];
  const pantalla = document.title.split('·')[0].trim();
  mostrarAccesoDenegado(
    rol.etiqueta,
    `La pantalla «${pantalla}» no está disponible para el rol ${rol.etiqueta}.`,
    urlPara(rol.inicio, sesion.rol),
    `Ir a mi inicio (${rol.etiqueta})`
  );
}

enhanceResponsiveTables();
initSectionMotion();
