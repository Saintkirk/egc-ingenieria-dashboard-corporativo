// Utilidades de interfaz compartidas: escape de texto, chips de estado y avisos de transición.
import { ESTADOS, REQUISITOS, listarEstados, requisitosSitio } from './store.js';

export const esc = texto => String(texto).replace(/[&<>"']/g, c => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

export const chip = (estado, { atraso = false, visitaFallida = false } = {}) => {
  if (!Number.isInteger(estado) || estado < 0 || estado >= ESTADOS.length) return '<span class="chip status-chip status-chip--invalid">Estado desconocido</span>';
  const meta = listarEstados().find(item => item.index === estado);
  if (!meta) return '<span class="chip status-chip status-chip--invalid">Estado desconocido</span>';
  const nombre = meta.nombre;
  const posicion = String(meta.posicion).padStart(2, '0');
  const atrasoHtml = atraso ? '<span class="status-chip__late">Atraso</span>' : '';
  const fallidaExtra = Boolean(visitaFallida && Number(estado) !== 14);
  const fallidaHtml = fallidaExtra ? '<span class="status-chip__failed">Visita fallida</span>' : '';
  return `<span class="chip status-chip status-chip--phase-${meta.fase} s${Math.min(meta.posicion, 15)}${atraso ? ' status-chip--late' : ''}${fallidaExtra ? ' status-chip--failed-visit' : ''}" data-estado="${estado}" aria-label="Estado ${posicion} de ${listarEstados().length}: ${esc(nombre)}${fallidaExtra ? ' · Por visita fallida' : ''}${atraso ? ' · Con atraso' : ''}"><span class="status-chip__step" aria-hidden="true">${posicion}<span> / ${listarEstados().length}</span></span><span class="status-chip__name">${esc(nombre)}</span>${fallidaHtml}${atrasoHtml}</span>`;
};

export const checklistHtml = (sitio, titulo = 'Requisitos de avance') => {
  const completos = requisitosSitio(sitio);
  return `<section class="requirements" aria-label="${esc(titulo)}">
    <div class="requirements-head"><b>${esc(titulo)}</b><span>${Object.values(completos).filter(Boolean).length}/${REQUISITOS.length} completos</span></div>
    <ul class="requirements-list">${REQUISITOS.map(item => `<li class="requirement ${completos[item.id] ? 'is-complete' : 'is-pending'}">
      <span class="requirement-mark" aria-hidden="true">${completos[item.id] ? '✓' : '—'}</span><span>${esc(item.etiqueta)}</span>
    </li>`).join('')}</ul>
  </section>`;
};

let temporizador;

// Aviso flotante accesible (role="status"). Para una transición: titulo = sitio, texto = «Desde → Hacia».
export function mostrarAviso({ titulo, texto, detalle = '', tipo = 'ok' }) {
  let aviso = document.getElementById('aviso-global');
  if (!aviso) {
    aviso = document.createElement('div');
    aviso.id = 'aviso-global';
    aviso.className = 'toast';
    aviso.setAttribute('role', 'status');
    aviso.setAttribute('aria-live', 'polite');
    document.body.appendChild(aviso);
  }
  aviso.dataset.tipo = tipo;
  aviso.innerHTML =
    `<div class="toast-body"><b>${esc(titulo)}</b><span class="toast-texto">${texto}</span>` +
    (detalle ? `<small>${esc(detalle)}</small>` : '') +
    `</div><button type="button" class="toast-cerrar" aria-label="Cerrar aviso">×</button>`;
  aviso.hidden = false;
  aviso.querySelector('.toast-cerrar').addEventListener('click', () => { aviso.hidden = true; });
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { aviso.hidden = true; }, 8000);
}

export const avisoTransicion = (r, rolEtiqueta, remote = false) => mostrarAviso({
  titulo: `Sitio ${r.sitio.id} · ${r.sitio.nombre}`,
  texto: r.desde === r.hacia
    ? `Informe aprobado · <b>${esc(r.hacia)}</b>`
    : `<b>${esc(r.desde)}</b> <span aria-hidden="true">→</span><span class="sr-only">a</span> <b>${esc(r.hacia)}</b>`,
  detalle: `Transición validada para el rol ${rolEtiqueta} · ${remote ? 'sincronizada con la API demo' : 'guardada en la demo local'}`
});

export const avisoRechazo = (error, rolEtiqueta) => mostrarAviso({
  titulo: 'Acción rechazada (simula 403/409 del backend)',
  texto: esc(error),
  detalle: `Rol ${rolEtiqueta}`,
  tipo: 'error'
});

// Pantalla de acceso denegado para el rol activo
export function mostrarAccesoDenegado(rolEtiqueta, motivo, inicioHref, inicioTexto) {
  const principal = document.querySelector('main');
  if (!principal) return;
  const h1 = document.querySelector('.top h1');
  if (h1) h1.textContent = 'Acceso denegado';
  principal.innerHTML =
    `<section class="card acceso-denegado" role="alert">` +
    `<span class="chip s8">403 · Prohibido</span>` +
    `<h2>${esc(motivo)}</h2>` +
    `<p class="text-sm text-muted mt-2">Tu sesión simulada tiene el rol <b>${esc(rolEtiqueta)}</b>. ` +
    `En el sistema real el backend valida el permiso en cada solicitud y responde 403; ` +
    `la interfaz solo oculta lo que el rol no puede hacer (informe, sección 5.2).</p>` +
    `<div class="flex gap-2 mt-3 flex-wrap">` +
    `<a class="btn" href="${inicioHref}">${esc(inicioTexto)}</a>` +
    `<a class="btn g" href="login.html">Cambiar de rol</a></div></section>`;
}
