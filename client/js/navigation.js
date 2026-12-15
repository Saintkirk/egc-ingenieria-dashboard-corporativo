import { svgIcon, ICONS } from './icons.js';
import { ROLES, MENU_PUBLICO, urlPara, etiquetaUsuario } from './roles.js';
import { obtenerTemaActual, sincronizarBotonesTema, themeToggleButtonHtml } from './theme.js';
import { initNotificaciones } from './notifications.js';

const esc = texto => String(texto).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const buildNavLink = (archivo, label, icon, rol) => {
  const href = rol ? urlPara(archivo, rol) : archivo;
  return `<a class="nav-link" href="${href}" data-route="${archivo}"><span class="nav-link-icon">${svgIcon(ICONS[icon])}</span><span class="nav-link-text">${label}</span>${svgIcon(ICONS.arrowRight, 'nav-link-arrow')}</a>`;
};

const logoutButtonHtml = (label = 'Salir', extraClass = '') =>
  `<a class="logout-btn${extraClass ? ` ${extraClass}` : ''}" href="login.html">${svgIcon(ICONS.logout, 'logout-btn__icon')}<span>${label}</span></a>`;

const logoUrl = () => new URL(
  location.pathname.includes('/client/') ? '../brand/logo-egc-azul.png' : 'brand/logo-egc-azul.png',
  document.baseURI,
).href;

// Grupos de menú de un rol (o del menú público si no hay sesión)
const buildNavGroups = rol => (rol ? ROLES[rol].grupos : MENU_PUBLICO).map(g => `
        <section class="nav-group" data-nav-group="${g.id}">
          <button class="nav-group-toggle" type="button" aria-expanded="false" aria-controls="nav-${g.id}">${svgIcon(ICONS[g.icono])}<span>${g.titulo}</span>${svgIcon(ICONS.chevron, 'nav-chevron')}</button>
          <div class="nav-collapse" id="nav-${g.id}"><div class="nav-clip"><div class="nav-links">
            ${g.links.map(([archivo, label, icon]) => buildNavLink(archivo, label, icon, rol)).join('\n            ')}
          </div></div></div>
        </section>`).join('');

export function initDesktopNav(currentRoute, rol = null, usuario = null) {
  const desktopSide = document.querySelector('.side');
  if (!desktopSide) return;

  desktopSide.innerHTML = `
    <a class="brand" href="login.html" aria-label="EGC Ingeniería, inicio de sesión">
      <span class="brand-mark"><img src="${logoUrl()}" alt="EGC Ingeniería"></span>
    </a>
    <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="primary-nav">${svgIcon(ICONS.menu)}<span>Menú</span></button>
    <nav class="primary-nav" id="primary-nav" aria-label="Navegación principal">
      <div class="primary-nav-inner">
        <div class="nav-label">${rol ? 'Plataforma' : 'Demostración'}</div>${buildNavGroups(rol)}
      </div>
    </nav>
    <div class="side-bottom">
      <div class="side-bottom-row">
        <div class="side-role-info">
          <span class="side-role-caption">${rol ? 'Perfil activo' : 'Modo'}</span>
          <strong>${rol ? esc(usuario ? etiquetaUsuario(usuario) : ROLES[rol].etiqueta) : 'Vista pública'}</strong>
        </div>
        ${rol ? logoutButtonHtml('Cerrar sesión', 'logout-btn--sidebar') : ''}
      </div>
    </div>`;

  // El encabezado muestra notificaciones, selector de tema y usuario del rol activo
  const cabeceraUsuario = document.querySelector('.top .u');
  const toggleHtml = themeToggleButtonHtml(obtenerTemaActual());
  if (rol && cabeceraUsuario) {
    cabeceraUsuario.innerHTML = `<span class="notif-slot" data-notif-slot></span>${toggleHtml}<span class="user-email">${esc(usuario?.correo ?? ROLES[rol].correo)}</span><span class="user-divider" aria-hidden="true">|</span>${logoutButtonHtml('Salir', 'user-exit')}`;
    initNotificaciones(rol, document, usuario);
  } else if (cabeceraUsuario) {
    cabeceraUsuario.insertAdjacentHTML('afterbegin', toggleHtml);
  }
  sincronizarBotonesTema(obtenerTemaActual());

  desktopSide.querySelectorAll('.nav-link[data-route]').forEach(a => {
    if (a.dataset.route === currentRoute) {
      a.setAttribute('aria-current', 'page');
      a.closest('.nav-group')?.classList.add('is-open');
    }
  });

  // Con un solo grupo (todos los roles salvo el índice) el menú queda abierto: es lo único que el rol puede hacer
  const grupos = desktopSide.querySelectorAll('.nav-group');
  if (grupos.length === 1) grupos[0].classList.add('is-open');

  desktopSide.querySelectorAll('.nav-group-toggle').forEach(button => {
    const group = button.closest('.nav-group');
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    const setOpen = open => {
      group.classList.toggle('is-open', open);
      button.setAttribute('aria-expanded', String(open));
      panel.setAttribute('aria-hidden', String(!open));
      panel.inert = !open;
    };
    setOpen(group.classList.contains('is-open'));
    button.addEventListener('click', () => setOpen(button.getAttribute('aria-expanded') !== 'true'));
  });

  const menuButton = desktopSide.querySelector('.nav-toggle');
  menuButton?.addEventListener('click', () => {
    const open = menuButton.getAttribute('aria-expanded') !== 'true';
    menuButton.setAttribute('aria-expanded', String(open));
    desktopSide.classList.toggle('nav-open', open);
    document.getElementById('primary-nav').inert = !open && matchMedia('(max-width: 900px)').matches;
  });

  const syncNav = () => {
    const isCompact = matchMedia('(max-width: 900px)').matches;
    if (!isCompact) {
      desktopSide.classList.remove('nav-open');
      menuButton?.setAttribute('aria-expanded', 'false');
      document.getElementById('primary-nav').inert = false;
    } else {
      document.getElementById('primary-nav').inert = menuButton?.getAttribute('aria-expanded') !== 'true';
    }
  };
  addEventListener('resize', syncNav, { passive: true });
  syncNav();

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (menuButton?.getAttribute('aria-expanded') === 'true') {
      menuButton.setAttribute('aria-expanded', 'false');
      desktopSide.classList.remove('nav-open');
      document.getElementById('primary-nav').inert = true;
      menuButton.focus();
      return;
    }
    const focusedGroup = document.activeElement.closest('.nav-group')?.querySelector('.nav-group-toggle[aria-expanded="true"]');
    const expandedGroups = [...desktopSide.querySelectorAll('.nav-group-toggle[aria-expanded="true"]')];
    const target = focusedGroup || expandedGroups[expandedGroups.length - 1];
    if (!target) return;
    const panel = document.getElementById(target.getAttribute('aria-controls'));
    target.setAttribute('aria-expanded', 'false');
    target.closest('.nav-group').classList.remove('is-open');
    panel.setAttribute('aria-hidden', 'true');
    panel.inert = true;
    target.focus();
  });
}

export function initMobileNav(currentRoute, rol = null, usuario = null) {
  const mobileBar = document.querySelector('.mov .bar');
  if (!mobileBar || !rol) return;

  const { etiqueta, identidad, grupos } = ROLES[rol];
  const links = grupos.flatMap(g => g.links).filter(([archivo]) => archivo).map(([archivo, label]) => [archivo, label]);
  const role = esc(usuario ? etiquetaUsuario(usuario) : `${etiqueta} · ${identidad}`);

  mobileBar.innerHTML = `<div class="mobile-brand"><span class="brand-mark"><img src="${logoUrl()}" alt="EGC Ingeniería"></span><span>EGC <em>Ingeniería</em><small>${role} · ${logoutButtonHtml('Salir', 'logout-btn--inline')}</small></span></div><div class="mobile-bar-actions">${themeToggleButtonHtml(obtenerTemaActual())}<button class="mobile-menu-toggle" type="button" aria-expanded="false" aria-controls="mobile-menu">${svgIcon(ICONS.menu, '')}<span>Secciones</span></button></div>`;

  const menu = document.createElement('nav');
  menu.className = 'mobile-menu';
  menu.id = 'mobile-menu';
  menu.setAttribute('aria-label', 'Secciones del prototipo');
  menu.innerHTML = `<div class="mobile-menu-clip"><div class="mobile-menu-links">${links.map(([href, label]) => `<a href="${urlPara(href, rol)}"${currentRoute === href ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</div></div>`;
  mobileBar.insertAdjacentElement('afterend', menu);

  const toggle = mobileBar.querySelector('.mobile-menu-toggle');
  const setMenu = open => {
    toggle.setAttribute('aria-expanded', String(open));
    menu.classList.toggle('is-open', open);
    menu.setAttribute('aria-hidden', String(!open));
    menu.inert = !open;
  };
  // En pantallas grandes las secciones quedan siempre visibles; en celular se despliegan con el boton.
  const escritorio = window.matchMedia('(min-width: 1024px)');
  const sincronizar = () => setMenu(escritorio.matches);
  sincronizar();
  escritorio.addEventListener('change', sincronizar);
  toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !escritorio.matches && toggle.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      toggle.focus();
    }
  });
}

export function enhanceResponsiveTables() {
  const headers = [...document.querySelectorAll('table.res thead th')].map(th => th.textContent.trim());
  document.querySelectorAll('table.res tbody tr').forEach(row => {
    [...row.cells].forEach((cell, i) => {
      if (headers[i]) cell.dataset.label = headers[i];
    });
    if (row.classList.contains('clic')) {
      row.tabIndex = 0;
      row.setAttribute('role', 'link');
      row.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          row.click();
        }
      });
    }
  });
}
