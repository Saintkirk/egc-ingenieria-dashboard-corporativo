import { FASES_ESTADO, ROLES_ESTADO, listarEstados, crearEstadoPersonalizado } from './store.js';
import { esc, mostrarAviso } from './ui.js';

const etiquetaFase = fase => FASES_ESTADO.find(item => item.id === fase)?.etiqueta ?? 'Sin fase';

function renderizarEstados() {
  const estados = listarEstados();
  const insertarDespues = document.getElementById('estado-despues');
  if (insertarDespues) insertarDespues.innerHTML = `<option value="">Selecciona una etapa…</option>${estados.map(estado => {
    const terminal = estado.id === 'base-14';
    return `<option value="${estado.index}"${terminal ? ' disabled title="Etapa terminal; no tiene continuación"' : ''}>${String(estado.posicion).padStart(2, '0')} · ${esc(estado.nombre)}${terminal ? ' · terminal' : ''}</option>`;
  }).join('')}`;
  const lista = document.querySelector('[data-workflow-state-list]');
  if (lista) lista.innerHTML = estados.map(estado => `<li><span class="configured-state-order">${String(estado.posicion).padStart(2, '0')}</span><span class="configured-state-copy"><b>${esc(estado.nombre)}</b>${estado.subtitulo ? `<small>${esc(estado.subtitulo)}</small>` : ''}</span><span class="configured-state-meta">${esc(etiquetaFase(estado.fase))}${estado.personalizado ? ` · ${esc(ROLES_ESTADO[estado.responsableRol])}` : ''}</span></li>`).join('');
}

export function initStateCreationFlow(rol = 'jefe') {
  const form = document.getElementById('form-estado-operativo');
  if (!form) return;
  renderizarEstados();
  const message = document.querySelector('[data-state-form-message]');
  form.addEventListener('submit', event => {
    event.preventDefault();
    const formData = new FormData(form);
    const result = crearEstadoPersonalizado({
      nombre: formData.get('nombre'), fase: formData.get('fase'), despuesDe: formData.get('despuesDe'),
      responsableRol: formData.get('responsableRol'), subtitulo: formData.get('subtitulo'),
    }, rol);
    if (!result.ok) {
      if (message) { message.textContent = result.error; message.dataset.type = 'error'; }
      const error = result.error.toLowerCase();
      const field = error.includes('nombre') ? 'nombre'
        : error.includes('fase') ? 'fase'
          : error.includes('insert') || error.includes('etapa') || error.includes('estado') ? 'despuesDe'
            : error.includes('responsable') || error.includes('rol') ? 'responsableRol' : null;
      if (field) form.querySelector(`[name="${field}"]`)?.focus();
      return;
    }
    form.reset();
    renderizarEstados();
    if (message) {
      message.textContent = `Estado «${result.estado.nombre}» creado como etapa ${String(result.estado.posicion).padStart(2, '0')}. Responsable: ${ROLES_ESTADO[result.estado.responsableRol]}.`;
      message.dataset.type = 'success';
    }
    mostrarAviso({ titulo: 'Estado operativo creado', texto: `<b>${esc(result.estado.nombre)}</b> quedó en el flujo.`, detalle: `Fase ${esc(etiquetaFase(result.estado.fase))} · ${ROLES_ESTADO[result.estado.responsableRol]} avanza desde esta etapa.` });
  });
}
