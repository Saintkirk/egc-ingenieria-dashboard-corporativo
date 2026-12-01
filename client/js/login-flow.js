import { ROLES, urlPara, iniciarSesionDemo } from './roles.js';

const esc = texto => String(texto).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const perfilCard = (rol, perfil) => `
  <article class="profile-card" data-profile-card="${esc(rol)}">
    <button class="profile-card-select" type="button" data-select-role="${esc(rol)}" aria-label="Seleccionar perfil ${esc(perfil.etiqueta)}">
      <div class="profile-card-head">
        <div><span class="profile-kicker">Perfil operativo</span><h3>${esc(perfil.etiqueta)}</h3></div>
        <span class="profile-initial" aria-hidden="true">${esc(perfil.etiqueta.charAt(0))}</span>
      </div>
      <p>${esc(perfil.descripcion)}</p>
      <ul>${perfil.permisos.map(permiso => `<li>${esc(permiso)}</li>`).join('')}</ul>
      <span class="profile-card-cta">Continuar con este perfil <span aria-hidden="true">→</span></span>
    </button>
  </article>`;

export function initLoginFlow() {
  const container = document.querySelector('[data-login-profiles]');
  const form = document.querySelector('[data-login-form]');
  if (!container || !form) return;

  container.innerHTML = Object.entries(ROLES).map(([rol, perfil]) => perfilCard(rol, perfil)).join('');
  const profileStep = document.querySelector('[data-login-step="profiles"]');
  const selectedCard = form.querySelector('[data-login-selected-card]');
  const selectedLabel = form.querySelector('[data-login-selected]');
  const emailInput = form.querySelector('#login-email');
  const passwordInput = form.querySelector('#login-password');
  const error = form.querySelector('[data-login-error]');
  let selectedRole = null;

  const showError = message => {
    error.textContent = message;
    error.hidden = !message;
  };

  const selectRole = rol => {
    const perfil = ROLES[rol];
    if (!perfil) return;
    selectedRole = rol;
    container.querySelectorAll('.profile-card').forEach(card => card.classList.toggle('is-selected', card.dataset.profileCard === rol));
    selectedCard.innerHTML = `<span class="profile-initial" aria-hidden="true">${esc(perfil.etiqueta.charAt(0))}</span><div><b>${esc(perfil.etiqueta)}</b><small>${esc(perfil.correo)} · ${esc(perfil.identidad)}</small></div>`;
    selectedLabel.textContent = `${perfil.etiqueta} · ${perfil.identidad}`;
    emailInput.value = perfil.correo;
    showError('');
    profileStep.hidden = true;
    form.hidden = false;
    emailInput.focus();
  };

  container.addEventListener('click', event => {
    const button = event.target.closest('[data-select-role]');
    if (button) selectRole(button.dataset.selectRole);
  });

  form.querySelector('[data-login-change]')?.addEventListener('click', () => {
    form.hidden = true;
    profileStep.hidden = false;
    container.querySelector(`[data-profile-card="${CSS.escape(selectedRole || '')}"] button`)?.focus();
  });

  form.querySelector('[data-password-toggle]')?.addEventListener('click', event => {
    const button = event.currentTarget;
    const visible = passwordInput.type === 'text';
    passwordInput.type = visible ? 'password' : 'text';
    button.textContent = visible ? 'Mostrar' : 'Ocultar';
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!selectedRole) return showError('Selecciona un perfil para continuar.');
    if (!emailInput.validity.valid) return showError('Ingresa un correo corporativo válido.');
    if (passwordInput.value !== 'demo2026') return showError('La clave de demostración no coincide. Usa demo2026.');
    iniciarSesionDemo(selectedRole);
    window.location.href = urlPara(ROLES[selectedRole].inicio, selectedRole);
  });
}
