import { ROLES, urlPara, iniciarSesionDemo, etiquetaUsuario } from './roles.js';
import { USUARIOS, usuarioPorId } from '../../shared/demo-users.ts';

const esc = texto => String(texto).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const INTERVALO_FONDO = 5000;
export const ROLES_DISPONIBLES_LOGIN = Object.keys(ROLES);

// Rota las fotos del hero; el fundido cruzado queda a cargo de CSS.
function iniciarFondos() {
  const fotos = [...document.querySelectorAll('.login-page-photo')];
  if (fotos.length < 2) return;
  let actual = Math.max(0, fotos.findIndex(foto => foto.classList.contains('is-active')));
  let temporizador = null;

  const avanzar = () => {
    fotos[actual].classList.remove('is-active');
    actual = (actual + 1) % fotos.length;
    fotos[actual].classList.add('is-active');
  };
  const iniciar = () => { temporizador ??= window.setInterval(avanzar, INTERVALO_FONDO); };
  const detener = () => { window.clearInterval(temporizador); temporizador = null; };
  const sincronizarCicloPagina = () => {
    const activa = fotos.findIndex(foto => foto.classList.contains('is-active'));
    if (activa >= 0) actual = activa;
    if (document.hidden) detener();
    else iniciar();
  };

  if (!fotos.some(foto => foto.classList.contains('is-active'))) fotos[actual].classList.add('is-active');
  document.addEventListener('visibilitychange', sincronizarCicloPagina);
  window.addEventListener('pageshow', sincronizarCicloPagina);
  window.addEventListener('pagehide', detener);
  fotos.forEach(foto => {
    const url = getComputedStyle(foto).backgroundImage.match(/url\("?([^")]+)"?\)/)?.[1];
    if (url) new Image().src = url;
  });
  sincronizarCicloPagina();
}

const iconoSvg = paths => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

// Íconos del menú de acceso, alineados con el lenguaje visual de la cabecera.
const ICONOS_ACCESO = {
  jefe: iconoSvg('<circle cx="12" cy="8.5" r="3.2"/><path d="M5 20c0-3.3 3.1-5.6 7-5.6s7 2.3 7 5.6"/>'),
  revisor: iconoSvg('<path d="M9 4.5h6M8 4.5H6.5v15h11v-15H16"/><path d="M9.5 10h5M9.5 13.5h5M9.5 17h3"/>'),
  terreno: iconoSvg('<path d="M12 4.5v15M8.5 19.5h7M12 4.5 7 9M12 4.5l5 4.5"/><path d="M6.5 9.5a4 4 0 0 0 3 3M17.5 9.5a4 4 0 0 1-3 3"/>'),
  dibujante: iconoSvg('<path d="M15.5 4.5 19.5 8.5 8.5 19.5H4.5v-4z"/><path d="m13 7 4 4"/>')
};

// Una fila por usuario del catálogo: terreno y dibujante tienen más de una persona o equipo.
const perfilFila = usuario => `
  <button class="login-profile" type="button" data-select-role="${esc(usuario.rol)}" data-select-user="${esc(usuario.id)}">
    <span class="login-profile-icon">${ICONOS_ACCESO[usuario.rol] ?? ICONOS_ACCESO.jefe}</span>
    <span class="login-profile-label">${esc(etiquetaUsuario(usuario))}</span>
    <svg class="login-profile-go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
  </button>`;

export const perfilesLoginHtml = () => USUARIOS
  .filter(usuario => ROLES_DISPONIBLES_LOGIN.includes(usuario.rol))
  .map(perfilFila)
  .join('');

export function initLoginFlow() {
  iniciarFondos();
  const acceso = document.querySelector('.login-access');
  const container = document.querySelector('[data-login-profiles]');
  const form = document.querySelector('[data-login-form]');
  if (!container || !form) return;

  container.innerHTML = perfilesLoginHtml();

  const profileStep = document.querySelector('[data-login-step="profiles"]');
  const selectedCard = form.querySelector('[data-login-selected-card]');
  const emailInput = form.querySelector('#login-email');
  const passwordInput = form.querySelector('#login-password');
  const error = form.querySelector('[data-login-error]');
  let selectedUser = null;

  const showError = message => {
    error.textContent = message;
    error.hidden = !message;
  };

  const mostrarPerfiles = () => {
    form.hidden = true;
    profileStep.hidden = false;
  };

  const selectUser = id => {
    const usuario = usuarioPorId(id);
    if (!usuario || !ROLES[usuario.rol]) return;
    selectedUser = usuario;
    container.querySelectorAll('.login-profile').forEach(fila => fila.classList.toggle('is-selected', fila.dataset.selectUser === id));
    selectedCard.innerHTML = `<span class="login-selected-icon">${ICONOS_ACCESO[usuario.rol] ?? ''}</span><div><b>${esc(ROLES[usuario.rol].etiqueta)}</b><small>${esc(usuario.correo)} · ${esc(usuario.nombre)}</small></div>`;
    emailInput.value = usuario.correo;
    showError('');
    profileStep.hidden = true;
    form.hidden = false;
    emailInput.focus();
  };

  container.addEventListener('click', event => {
    const button = event.target.closest('[data-select-user]');
    if (button) selectUser(button.dataset.selectUser);
  });

  form.querySelector('[data-login-change]')?.addEventListener('click', () => {
    mostrarPerfiles();
    container.querySelector(`[data-select-user="${CSS.escape(selectedUser?.id || '')}"]`)?.focus();
  });

  form.querySelector('[data-password-toggle]')?.addEventListener('click', event => {
    const button = event.currentTarget;
    const visible = passwordInput.type === 'text';
    passwordInput.type = visible ? 'password' : 'text';
    button.textContent = visible ? 'Mostrar' : 'Ocultar';
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!selectedUser) return showError('Selecciona un perfil para continuar.');
    if (!emailInput.validity.valid) return showError('Ingresa un correo corporativo válido.');
    if (passwordInput.value !== 'demo2026') return showError('La clave de demostración no coincide. Usa demo2026.');
    iniciarSesionDemo(selectedUser.id);
    window.location.href = urlPara(ROLES[selectedUser.rol].inicio, selectedUser.rol);
  });

  if (acceso) {
    // El desplegable solo se abre mediante la interacción nativa con <summary>.
    // El panel se cierra al hacer clic fuera o con Escape.
    document.addEventListener('click', event => {
      if (acceso.open && !acceso.contains(event.target)) acceso.open = false;
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !acceso.open) return;
      acceso.open = false;
      acceso.querySelector('summary')?.focus();
    });
  }

}
