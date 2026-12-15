import {
  FASES_ESTADO, ROLES_ESTADO, listarEstados, listarSitios,
  crearEstadoPersonalizado, editarEstadoPersonalizado, eliminarEstadoPersonalizado,
} from './store.js';
import { esc, mostrarAviso } from './ui.js';
import { abrirModalConfirmacion, abrirModalEditarEstado, abrirModalInfo } from './modal.js';
import { actualizarNotificaciones } from './notifications.js';

const etiquetaFase = fase => FASES_ESTADO.find(item => item.id === fase)?.etiqueta ?? 'Sin fase';

function renderizarEstados() {
  const estados = listarEstados();
  const sitios = listarSitios();
  const conteoPorIndice = new Map();
  sitios.forEach(s => {
    const idx = Number(s.estado);
    conteoPorIndice.set(idx, (conteoPorIndice.get(idx) ?? 0) + 1);
  });

  const insertarDespues = document.getElementById('estado-despues');
  if (insertarDespues) insertarDespues.innerHTML = `<option value="">Selecciona una etapa…</option>${estados.map(estado => {
    const terminal = estado.id === 'base-14';
    return `<option value="${estado.index}"${terminal ? ' disabled title="Etapa terminal; no tiene continuación"' : ''}>${String(estado.posicion).padStart(2, '0')} · ${esc(estado.nombre)}${terminal ? ' · terminal' : ''}</option>`;
  }).join('')}`;

  const lista = document.querySelector('[data-workflow-state-list]');
  if (!lista) return;
  lista.innerHTML = estados.map(estado => {
    const enEtapa = conteoPorIndice.get(estado.index) ?? 0;
    const accionesHtml = `<div class="configured-state-actions">
      <button type="button" class="configured-state-btn" data-edit-state="${esc(estado.id)}">Editar</button>
      <button type="button" class="configured-state-btn configured-state-btn--danger" data-delete-state="${esc(estado.id)}">Eliminar</button>
    </div>`;
    const badges = [
      estado.personalizado
        ? '<span class="configured-state-badge">Personalizado</span>'
        : '<span class="configured-state-badge configured-state-badge--base">Plantilla base</span>',
      enEtapa > 0 ? `<span class="configured-state-sites">${enEtapa} ${enEtapa === 1 ? 'sitio' : 'sitios'}</span>` : '',
    ].filter(Boolean).join('');

    return `<li class="${estado.personalizado ? 'configured-state-item--custom' : ''}" data-state-id="${esc(estado.id)}">
      <span class="configured-state-order">${String(estado.posicion).padStart(2, '0')}</span>
      <span class="configured-state-copy">
        <span class="configured-state-title-row"><b>${esc(estado.nombre)}</b>${badges}</span>
        ${estado.subtitulo ? `<small>${esc(estado.subtitulo)}</small>` : ''}
      </span>
      <span class="configured-state-side">
        <span class="configured-state-meta">${esc(etiquetaFase(estado.fase))}${estado.personalizado ? ` · ${esc(ROLES_ESTADO[estado.responsableRol])}` : ''}</span>
        ${accionesHtml}
      </span>
    </li>`;
  }).join('');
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
    actualizarNotificaciones(rol);
    if (message) {
      message.textContent = `Estado «${result.estado.nombre}» creado como etapa ${String(result.estado.posicion).padStart(2, '0')}. Responsable: ${ROLES_ESTADO[result.estado.responsableRol]}.`;
      message.dataset.type = 'success';
    }
    mostrarAviso({ titulo: 'Estado operativo creado', texto: `<b>${esc(result.estado.nombre)}</b> quedó en el flujo.`, detalle: `Fase ${esc(etiquetaFase(result.estado.fase))} · ${ROLES_ESTADO[result.estado.responsableRol]} avanza desde esta etapa.` });
  });

  const lista = document.querySelector('[data-workflow-state-list]');
  lista?.addEventListener('click', async event => {
    const btnEdit = event.target.closest('[data-edit-state]');
    if (btnEdit) {
      const id = btnEdit.dataset.editState;
      const estados = listarEstados();
      const idxOrden = estados.findIndex(item => item.id === id);
      const estado = estados[idxOrden];
      if (!estado) return;
      const etapasPosicion = estados.filter(item => item.id !== id && item.id !== 'base-14');
      const previo = idxOrden > 0 ? estados[idxOrden - 1] : etapasPosicion[0];
      const cambios = await abrirModalEditarEstado({
        estado,
        fases: FASES_ESTADO,
        roles: ROLES_ESTADO,
        etapasPosicion,
        despuesDeActual: previo?.id ?? '',
      });
      if (!cambios) return;
      const res = editarEstadoPersonalizado(id, cambios, rol);
      if (!res.ok) {
        if (message) { message.textContent = res.error; message.dataset.type = 'error'; }
        mostrarAviso({ titulo: 'No se pudo actualizar la etapa', texto: esc(res.error), tipo: 'error' });
        return;
      }
      renderizarEstados();
      actualizarNotificaciones(rol);
      if (message) {
        message.textContent = `Estado «${res.estado.nombre}» actualizado (etapa ${String(res.estado.posicion).padStart(2, '0')}).`;
        message.dataset.type = 'success';
      }
      mostrarAviso({
        titulo: 'Estado actualizado',
        texto: `<b>${esc(res.estado.nombre)}</b> se actualizó en el flujo.`,
        detalle: res.estado.personalizado
          ? `Fase ${esc(etiquetaFase(res.estado.fase))} · Responsable: ${ROLES_ESTADO[res.estado.responsableRol]}.`
          : `Fase ${esc(etiquetaFase(res.estado.fase))} · Plantilla operativa actualizada en esta demo.`,
      });
      return;
    }

    const btnDelete = event.target.closest('[data-delete-state]');
    if (btnDelete) {
      const id = btnDelete.dataset.deleteState;
      const estado = listarEstados().find(item => item.id === id);
      if (!estado) return;
      if (!estado.personalizado) {
        await abrirModalInfo({
          titulo: `Etapa de plantilla base · «${estado.nombre}»`,
          mensaje: 'Esta etapa pertenece al flujo operativo base configurado para la demo de EGC Ingeniería y mantiene transiciones activas en el sistema.',
          detalle: 'En despliegues multi-empresa para otras compañías de telecomunicaciones, cada organización define su propio catálogo inicial de etapas (con más o menos pasos). En esta demo puedes editar su nombre/descripción o agregar, editar y eliminar etapas personalizadas.',
          textoConfirmar: 'Entendido',
        });
        return;
      }
      const sitiosAfectados = listarSitios().filter(s => Number(s.estado) === estado.index);
      const detalle = sitiosAfectados.length
        ? `Hay ${sitiosAfectados.length} ${sitiosAfectados.length === 1 ? 'sitio' : 'sitios'} actualmente en esta etapa (${sitiosAfectados.map(s => s.id).join(', ')}). Al eliminarla se reubicarán de forma segura en su etapa operativa base.`
        : 'Ningún sitio se encuentra actualmente en esta etapa; las etapas base permanecerán intactas.';
      const confirmado = await abrirModalConfirmacion({
        titulo: `Eliminar etapa «${estado.nombre}»`,
        mensaje: `¿Confirmas que deseas eliminar la etapa personalizada «${estado.nombre}» del flujo operativo?`,
        detalle,
        textoConfirmar: 'Sí, eliminar etapa',
        textoCancelar: 'Conservar etapa',
        variante: 'peligro',
      });
      if (!confirmado) return;
      const res = eliminarEstadoPersonalizado(id, rol);
      if (!res.ok) {
        if (message) { message.textContent = res.error; message.dataset.type = 'error'; }
        mostrarAviso({ titulo: 'No se pudo eliminar la etapa', texto: esc(res.error), tipo: 'error' });
        return;
      }
      renderizarEstados();
      actualizarNotificaciones(rol);
      const notaReubicados = res.sitiosReubicados.length
        ? ` Se reubicaron ${res.sitiosReubicados.length} ${res.sitiosReubicados.length === 1 ? 'sitio' : 'sitios'} en su etapa base.`
        : '';
      if (message) {
        message.textContent = `Etapa «${res.eliminado.nombre}» eliminada.${notaReubicados}`;
        message.dataset.type = 'success';
      }
      mostrarAviso({ titulo: 'Estado eliminado', texto: `Se eliminó la etapa <b>${esc(res.eliminado.nombre)}</b>.`, detalle: notaReubicados.trim() || 'El orden de las demás etapas se ajustó automáticamente.' });
    }
  });
}
