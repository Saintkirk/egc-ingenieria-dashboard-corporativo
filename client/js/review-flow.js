import {
  ESTADOS, listarSitios, obtenerSitio, obtenerEstado, accionSiguiente, motivoBloqueo,
  revisarInforme, persistirRevision, aplicarAccion, registrarEvidencia, requisitosFaltantes,
} from './store.js';
import { ROLES, urlPara } from './roles.js';
import { avisoTransicion, avisoRechazo, checklistHtml, esc } from './ui.js';
import { abrirModalEvidencia } from './modal.js';
import { actualizarNotificaciones } from './notifications.js';

const ESTADOS_EN_COLA = new Set([6, 7, 8, 9, 10]);
const requiereDibujante = sitio => ['TSS Nuevo', 'Survey'].includes(sitio.tipo);
const requisitosRevision = sitio => ['fotografias', 'croquis', 'informe', ...(requiereDibujante(sitio) ? ['plano'] : [])];
const sitioIdDe = element => element?.closest('[data-sitio]')?.dataset.sitio;

const resumenEntregables = sitio => {
  const items = ['fotografias', 'croquis', 'informe', ...(requiereDibujante(sitio) ? ['plano'] : []), ...(sitio.cliente === 'WOM' && sitio.tipo === 'TSS Nuevo' ? ['fotomontaje'] : [])];
  const hechos = items.filter(tipo => sitio.evidencias?.[tipo]).length;
  return `${hechos}/${items.length} entregables · ${sitio.tipo}`;
};

function accionFila(sitio) {
  const estado = Number(sitio.estado);
  if (estado === 6) {
    const faltantes = requisitosFaltantes(sitio, requisitosRevision(sitio));
    return faltantes.length
      ? `<span class="waiting">Esperando: ${esc(faltantes.join(', '))}</span>`
      : `<button class="btn" type="button" data-review-select="${esc(sitio.id)}">Revisar</button>`;
  }
  if (estado === 7) {
    const destino = sitio.observacionDestino === 'dibujante' ? 'Dibujante' : 'Terreno';
    return `<span class="waiting">En corrección · ${destino}</span>`;
  }
  if (estado === 8) {
    const siguiente = accionSiguiente(sitio);
    const bloqueo = motivoBloqueo('revisor', sitio, siguiente);
    return bloqueo
      ? `<button class="btn" type="button" data-review-select="${esc(sitio.id)}">Preparar entrega</button>`
      : `<button class="btn" type="button" data-review-row-action="entregar" data-sitio="${esc(sitio.id)}">Registrar entrega</button>`;
  }
  if (estado === 9) return `<button class="btn" type="button" data-review-select="${esc(sitio.id)}">Registrar respuesta del cliente</button>`;
  if (estado === 10) return `<button class="btn" type="button" data-review-select="${esc(sitio.id)}">Derivar corrección</button>`;
  const siguiente = accionSiguiente(sitio);
  return siguiente?.roles.includes('revisor')
    ? `<button class="btn" type="button" data-review-row-action="${esc(siguiente.id)}" data-sitio="${esc(sitio.id)}">Avanzar estado</button>`
    : '<span class="waiting">Etapa a cargo de otro rol</span>';
}

function filasHtml(sitios, rol = 'revisor') {
  return sitios.map(sitio => {
    const estado = Number(sitio.estado);
    const meta = obtenerEstado(estado);
    const detalleHref = esc(urlPara('detalle.html', rol, { sitio: sitio.id }));
    return `<tr data-sitio="${esc(sitio.id)}">
      <td><a class="tracking-site-link" href="${detalleHref}"><b>${esc(sitio.id)}</b> · ${esc(sitio.nombre)}</a></td>
      <td class="hm">${esc(sitio.cliente)}</td>
      <td>${esc(resumenEntregables(sitio))}</td>
      <td>${esc(meta?.nombre ?? ESTADOS[estado] ?? 'Estado desconocido')}</td>
      <td><div class="review-row-actions">${accionFila(sitio)}<a class="btn g review-detail-link" href="${detalleHref}">Ver detalle</a></div></td>
    </tr>`;
  }).join('');
}

function controlesHtml(sitio) {
  const estado = Number(sitio.estado);
  const opcionesDestino = [
    '<option value="terreno">Terreno · informe / fotos</option>',
    ...(requiereDibujante(sitio) && sitio.dibujante ? ['<option value="dibujante">Dibujante · PN</option>'] : []),
  ].join('');
  const fmPendiente = sitio.cliente === 'WOM' && sitio.tipo === 'TSS Nuevo' && !sitio.evidencias?.fotomontaje;
  const fmHtml = fmPendiente && [6, 8].includes(estado)
    ? '<p class="text-sm text-muted mt-2">El expediente necesita un fotomontaje antes de la entrega.<br><button class="btn g mt-1" type="button" data-review-register-fm>Registrar fotomontaje FM</button></p>' : '';
  if (estado === 6) {
    return `<p>Revisa los entregables y emite el dictamen interno. Una observación debe indicar el responsable que recibirá la corrección.</p>
      <label class="text-sm mt-2" style="display:block">Destino de la corrección
        <select class="in" data-review-destination>${opcionesDestino}</select>
      </label>
      <label class="review-comment-field mt-2" style="display:block">Comentario de revisión
        <textarea class="in review-comment" data-review-comment maxlength="200" rows="3" placeholder="Describe la observación técnica…"></textarea>
      </label>
      <div class="flex gap-2 mt-2 flex-wrap"><button class="btn ok" type="button" data-review-result="aprobar">Aprobar internamente</button><button class="btn g" type="button" data-review-result="observar">Registrar observación</button></div>${fmHtml}`;
  }
  if (estado === 7) {
    const destino = sitio.observacionDestino === 'dibujante' ? 'Dibujante' : 'Terreno';
    return `<p>La corrección está asignada a ${destino}. El responsable la cerrará y el expediente volverá a esta bandeja.</p>`;
  }
  if (estado === 8) {
    const siguiente = accionSiguiente(sitio);
    const bloqueo = motivoBloqueo('revisor', sitio, siguiente);
    return `<p>La aprobación interna está registrada. Selecciona el canal y confirma la entrega para esperar respuesta del cliente.</p>
      <label class="text-sm mt-2" style="display:block">Canal de entrega
        <select class="in" data-delivery-channel>
          <option value="plataforma">Plataforma del cliente</option>
          <option value="correo">Correo electrónico</option>
        </select>
      </label>
      ${bloqueo ? `<p class="flow-blocked">No disponible: ${esc(bloqueo)}</p>` : ''}
      <button class="btn mt-2" type="button" data-review-workflow="entregar" ${bloqueo ? 'disabled' : ''}>Registrar entrega</button>${fmHtml}`;
  }
  if (estado === 9) {
    return `<p>Registra la respuesta recibida del cliente. Si observa el expediente, incluye su comentario para poder derivarlo a corrección.</p>
      <label class="review-comment-field mt-2" style="display:block">Comentario del cliente
        <textarea class="in review-comment" data-client-comment maxlength="200" rows="3" placeholder="Respuesta u observaciones del cliente…"></textarea>
      </label>
      <div class="flex gap-2 mt-2 flex-wrap"><button class="btn ok" type="button" data-review-workflow="aprobar_cliente">Cliente aprobó</button><button class="btn g" type="button" data-review-workflow="observacion_cliente">Cliente observó</button></div>`;
  }
  if (estado === 10) {
    return `<p>Observación del cliente: <b>${esc(sitio.observacion || 'Sin comentario registrado')}</b></p>
      <label class="text-sm mt-2" style="display:block">Derivar corrección a
        <select class="in" data-review-destination>${opcionesDestino}</select>
      </label>
      <button class="btn g mt-2" type="button" data-review-workflow="derivar_observacion_cliente">Derivar a corrección</button>`;
  }
  const siguiente = accionSiguiente(sitio);
  return siguiente?.roles.includes('revisor')
    ? `<p>Este estado personalizado está a cargo del Revisor.</p><button class="btn" type="button" data-review-workflow="${esc(siguiente.id)}">${esc(siguiente.etiqueta)}</button>`
    : '<p>La etapa está a cargo de otro perfil.</p>';
}

export function initReviewFlow(rol = 'revisor') {
  const queue = document.querySelector('[data-review-queue]');
  const reviewCard = document.getElementById('resultado-revision');
  const heading = document.querySelector('[data-review-site]');
  const summary = document.querySelector('[data-review-summary]');
  const controls = document.querySelector('[data-review-actions]');
  const feedback = document.querySelector('[data-review-feedback]');
  if (!queue || !reviewCard || !heading || !summary || !controls || !feedback) return;

  let selectedId = null;
  const setFeedback = message => {
    feedback.textContent = message;
    feedback.hidden = !message;
  };
  const candidates = () => listarSitios().filter(sitio => {
    const meta = obtenerEstado(Number(sitio.estado));
    return ESTADOS_EN_COLA.has(Number(sitio.estado)) || (meta?.personalizado && meta.responsableRol === rol);
  });
  const renderQueue = () => {
    const sitios = candidates();
    queue.innerHTML = sitios.length ? filasHtml(sitios, rol) : '<tr><td colspan="5" class="waiting">No hay expedientes pendientes para el Revisor.</td></tr>';
    const reviewCount = document.querySelector('[data-review-count]');
    const followupCount = document.querySelector('[data-review-followup-count]');
    if (reviewCount) reviewCount.textContent = String(sitios.filter(sitio => Number(sitio.estado) === 6).length);
    if (followupCount) followupCount.textContent = String(sitios.filter(sitio => [8, 9, 10].includes(Number(sitio.estado))).length);
  };
  const renderPanel = () => {
    const sitio = selectedId ? obtenerSitio(selectedId) : null;
    if (!sitio) {
      heading.textContent = 'Selecciona un sitio con una acción disponible.';
      summary.textContent = 'Los dictámenes, entregas y respuestas del cliente se registran aquí según el estado del sitio.';
      controls.innerHTML = '';
      return;
    }
    selectedId = sitio.id;
    heading.textContent = `Sitio ${sitio.id} · ${sitio.nombre}`;
    const meta = obtenerEstado(Number(sitio.estado));
    const rondaInfo = sitio.rondaRevision ? ` · Ronda #${sitio.rondaRevision}` : '';
    const entregaInfo = sitio.entregaNumero ? ` · Entrega #${sitio.entregaNumero} (${sitio.canalEntrega === 'correo' ? 'Correo' : 'Plataforma'})` : '';
    summary.innerHTML = `<b>Estado:</b> ${esc(meta?.nombre ?? 'Personalizado')} · ${esc(sitio.cliente)} · ${esc(resumenEntregables(sitio))}${esc(rondaInfo)}${esc(entregaInfo)}${sitio.observacion ? `<p class="mt-1"><b>Observación:</b> ${esc(sitio.observacion)}</p>` : ''}${checklistHtml(sitio, 'Requisitos del expediente')}`;
    controls.innerHTML = controlesHtml(sitio);
  };
  const refresh = () => { renderQueue(); renderPanel(); actualizarNotificaciones(rol); };
  const selectSite = id => {
    if (!obtenerSitio(id)) return;
    selectedId = id;
    setFeedback('');
    renderPanel();
    reviewCard.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  };
  const runAction = (siteId, action, details = {}) => {
    const result = aplicarAccion(siteId, action, rol, details);
    if (!result.ok) {
      setFeedback(result.error);
      avisoRechazo(result.error, ROLES[rol].etiqueta);
      return;
    }
    setFeedback('');
    selectedId = result.sitio.id;
    refresh();
    avisoTransicion(result, ROLES[rol].etiqueta, result.remote);
  };

  queue.addEventListener('click', event => {
    const selectButton = event.target.closest('[data-review-select]');
    if (selectButton) return selectSite(selectButton.dataset.reviewSelect);
    const actionButton = event.target.closest('[data-review-row-action]');
    if (actionButton) runAction(sitioIdDe(actionButton), actionButton.dataset.reviewRowAction);
  });

  reviewCard.addEventListener('click', async event => {
    const fmButton = event.target.closest('[data-review-register-fm]');
    if (fmButton && selectedId) {
      const sitio = obtenerSitio(selectedId);
      const carga = await abrirModalEvidencia({ tipo: 'fotomontaje', etiquetaTipo: 'Fotomontaje FM', sitio: sitio ?? { id: selectedId, nombre: selectedId, cliente: 'WOM', tipo: 'TSS Nuevo' } });
      if (!carga) return;
      const result = registrarEvidencia(selectedId, 'fotomontaje', carga.nombre, rol, { url: carga.url, nota: carga.nota });
      if (!result.ok) {
        setFeedback(result.error);
        avisoRechazo(result.error, ROLES[rol].etiqueta);
        return;
      }
      setFeedback(`Fotomontaje FM (${carga.nombre}) registrado en el expediente.`);
      renderQueue();
      renderPanel();
      return;
    }

    const resultButton = event.target.closest('[data-review-result]');
    if (resultButton && selectedId) {
      const resultado = resultButton.dataset.reviewResult;
      const comentario = controls.querySelector('[data-review-comment]')?.value.trim() ?? '';
      const destino = controls.querySelector('[data-review-destination]')?.value ?? 'terreno';
      const result = revisarInforme(selectedId, resultado, comentario, destino);
      if (!result.ok) {
        setFeedback(result.error);
        avisoRechazo(result.error, ROLES[rol].etiqueta);
        return;
      }
      const persistence = await persistirRevision(selectedId, resultado, comentario, destino);
      if (!persistence.ok) {
        setFeedback(`El cambio quedó en la demo local, pero no se sincronizó: ${persistence.error}`);
        avisoRechazo(persistence.error, ROLES[rol].etiqueta);
      } else {
        setFeedback(resultado === 'aprobar' ? 'Aprobación interna registrada; el expediente queda listo para entrega.' : 'Observación registrada y derivada al responsable seleccionado.');
        avisoTransicion(result, ROLES[rol].etiqueta, persistence.remote);
      }
      selectedId = result.sitio.id;
      refresh();
      return;
    }

    const workflowButton = event.target.closest('[data-review-workflow]');
    if (workflowButton && selectedId) {
      const action = workflowButton.dataset.reviewWorkflow;
      const destination = controls.querySelector('[data-review-destination]')?.value;
      const canalEntrega = controls.querySelector('[data-delivery-channel]')?.value;
      const comment = controls.querySelector('[data-client-comment]')?.value.trim() ?? '';
      if (action === 'observacion_cliente' && !comment) {
        const message = 'La observación del cliente requiere un comentario.';
        setFeedback(message);
        avisoRechazo(message, ROLES[rol].etiqueta);
        return;
      }
      runAction(selectedId, action, { destino: destination, comentario: comment, canalEntrega });
    }
  });

  renderQueue();
  const primera = candidates().find(sitio => [6, 8, 9, 10].includes(Number(sitio.estado)) || obtenerEstado(Number(sitio.estado))?.personalizado);
  if (primera) selectSite(primera.id);
}
