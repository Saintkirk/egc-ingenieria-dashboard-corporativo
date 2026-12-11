import { obtenerSitio, obtenerEstado, accionSiguiente, revisarInforme, persistirRevision, requisitosFaltantes, registrarEvidencia } from './store.js';
import { ROLES, urlPara } from './roles.js';
import { avisoTransicion, avisoRechazo, mostrarAviso, checklistHtml, esc } from './ui.js';

export function initReviewFlow(rol = 'revisor') {
  const reviewHeadingSpan = document.querySelector('#resultado-revision b + span');
  const reviewCard = document.getElementById('resultado-revision');
  if (!reviewCard || !reviewHeadingSpan) return;

  const rows = [...document.querySelectorAll('table.res tbody tr')];
  const idDeFila = tr => tr.cells[0]?.textContent.match(/\d{4}/)?.[0];
  const contador = document.querySelector('.filtros > div b');

  // Las filas reflejan el estado real: lo ya aprobado o devuelto a terreno deja de estar «listo para revisar»
  const sincronizarFilas = () => {
    rows.forEach(tr => {
      const sitio = obtenerSitio(idDeFila(tr));
      const celda = tr.cells[tr.cells.length - 1];
      if (!sitio) return;
      const meta = obtenerEstado(Number(sitio.estado));
      if (meta?.personalizado) {
        const siguiente = accionSiguiente(sitio);
        if (tr.cells[3]) tr.cells[3].textContent = meta.nombre;
        if (siguiente?.roles.includes('revisor')) {
          celda.innerHTML = `<a class="btn" href="${urlPara('detalle.html', rol, { sitio: sitio.id })}">Avanzar estado</a>`;
        } else {
          const responsables = { jefe: 'Jefe de área', terreno: 'Equipo de terreno', contratista: 'Contratista', dibujante: 'Dibujante', revisor: 'Revisor' };
          celda.innerHTML = `<span class="waiting">Etapa a cargo de ${esc(responsables[meta.responsableRol] ?? 'otro rol')}</span>`;
        }
        return;
      }
      if (!tr.querySelector('a.btn[href="#resultado-revision"]')) return;
      if (sitio.estado < 6) {
        celda.innerHTML = '<span class="waiting">Esperando producción</span>';
      } else if (sitio.estado === 7) {
        celda.innerHTML = `<span class="waiting">En corrección · ${esc(sitio.observacionDestino === 'plano' ? 'dibujante' : 'terreno')}</span>`;
      } else if (requisitosFaltantes(sitio, ['fotografias', 'croquis', 'informe', ...(sitio.tipo === 'TSS Nuevo' || sitio.tipo === 'Survey' ? ['plano'] : [])]).length) {
        celda.innerHTML = '<span class="waiting">Esperando requisitos</span>';
      } else if (sitio.revision?.resultado === 'aprobado' || sitio.estado >= 8) {
        celda.innerHTML = `<span class="ok-texto">Aprobado ${esc(sitio.revision.fecha)}</span>`;
      }
    });
    if (contador) contador.textContent = rows.filter(tr => tr.querySelector('a.btn[href="#resultado-revision"]')).length;
  };
  sincronizarFilas();

  // Resumen contextual al cargar un sitio para revisión
  let summaryEl = reviewCard.querySelector('.review-site-summary');
  if (!summaryEl) {
    summaryEl = document.createElement('div');
    summaryEl.className = 'review-site-summary';
    summaryEl.style.marginTop = '8px';
    summaryEl.style.padding = '8px 10px';
    summaryEl.style.borderRadius = '6px';
    summaryEl.style.background = '#f4f6f8';
    summaryEl.style.fontSize = '12px';
    summaryEl.style.color = '#334e68';
    summaryEl.textContent = 'Selecciona «Revisar» en un sitio completo para cargar su documentación y emitir tu dictamen.';
    const actionsRow = reviewCard.querySelector('div[style*="display:flex"]');
    reviewCard.insertBefore(summaryEl, actionsRow || null);
  }

  // Mensaje de resultado al Aprobar o Registrar observación
  let feedbackEl = reviewCard.querySelector('.review-feedback');
  if (!feedbackEl) {
    feedbackEl = document.createElement('div');
    feedbackEl.className = 'warn review-feedback';
    feedbackEl.style.marginTop = '10px';
    feedbackEl.style.display = 'none';
    reviewCard.appendChild(feedbackEl);
  }

  const formatContentLower = contentText => {
    if (!contentText) return 'documentación cargada';
    return contentText.charAt(0).toLowerCase() + contentText.slice(1);
  };

  const selectRowForReview = (tr, shouldScroll = false) => {
    const siteText = tr.cells[0]?.textContent.trim() || '';
    const clientText = tr.cells[1]?.textContent.trim() || '';
    const deliverablesText = tr.cells[2]?.textContent.trim() || '';
    const statusText = tr.cells[3]?.textContent.trim() || '';

    rows.forEach(r => r.classList.remove('is-selected-review'));
    tr.classList.add('is-selected-review');

    reviewHeadingSpan.textContent = `(sitio ${siteText})`;
    const sitio = obtenerSitio(siteText.match(/\d{4}/)?.[0]);
    const ids = sitio?.tipo === 'TSS Nuevo' || sitio?.tipo === 'Survey'
      ? ['fotografias', 'croquis', 'informe', 'plano']
      : ['fotografias', 'croquis', 'informe'];
    const fmPendiente = sitio?.tipo === 'TSS Nuevo' && sitio?.cliente === 'WOM' && !sitio.evidencias?.fotomontaje;
    const faltantes = sitio ? requisitosFaltantes(sitio, ids) : [];
    summaryEl.innerHTML =
      `<b>Cargado para revisión:</b> sitio ${siteText} (${clientText}). ` +
      `Entregables disponibles: ${formatContentLower(deliverablesText)}. ` +
      `Estado actual: ${statusText}. ` +
      (faltantes.length
        ? `<span class="flow-blocked"><b>Dictamen bloqueado:</b> falta${faltantes.length > 1 ? 'n' : ''} ${esc(faltantes.join(', '))}.</span>`
        : 'Revisa los antecedentes y selecciona <b>Aprobar</b> o <b>Registrar observación</b>.') +
      (fmPendiente ? `<div class="mt-2"><button class="btn g" type="button" data-review-fm>Registrar fotomontaje FM</button> <small>El FM lo adjunta el revisor antes de entregar.</small></div>` : '') +
      (sitio ? checklistHtml(sitio, 'Requisitos antes del dictamen') : '');

    feedbackEl.style.display = 'none';
    feedbackEl.textContent = '';
    summaryEl.querySelector('[data-review-fm]')?.addEventListener('click', () => { const r = registrarEvidencia(sitio.id, 'fotomontaje', `fotomontaje-${sitio.id}-v1`, rol); if (r.ok) { Object.assign(sitio, r.sitio); selectRowForReview(tr, false); feedbackEl.textContent = 'Fotomontaje FM registrado en el expediente.'; feedbackEl.style.display = 'block'; } });

    if (shouldScroll) {
      reviewCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const filasRevisables = () => rows.filter(tr => tr.querySelector('a.btn[href="#resultado-revision"]'));

  rows.forEach(tr => {
    const reviewBtn = tr.querySelector('a.btn[href="#resultado-revision"]');
    if (!reviewBtn) return;

    reviewBtn.addEventListener('click', e => {
      e.preventDefault();
      selectRowForReview(tr, true);
    });
  });

  const firstReviewableRow = filasRevisables()[0];
  if (firstReviewableRow) {
    selectRowForReview(firstReviewableRow, false);
  }

  const approveBtn = reviewCard.querySelector('[data-review-result="aprobar"]');
  const observeBtn = reviewCard.querySelector('[data-review-result="observar"]');
  const comentarioInput = reviewCard.querySelector('#comentario-revision');
  const comentarioContador = reviewCard.querySelector('#comentario-revision-contador');
  const actualizarContador = () => {
    if (!comentarioInput || !comentarioContador) return;
    comentarioContador.textContent = `${comentarioInput.value.length}/200`;
  };
  comentarioInput?.addEventListener('input', actualizarContador);
  actualizarContador();
  const comentario = () => comentarioInput?.value.trim() ?? '';
  const sitioSeleccionado = () => reviewHeadingSpan.textContent.match(/\d{4}/)?.[0];

  const revisar = async (resultado, textoExito) => {
    const destino = reviewCard.querySelector('#destino-observacion')?.value || 'terreno';
    const textoComentario = comentario();
    if (textoComentario.length > 200) {
      feedbackEl.textContent = 'El comentario no puede superar los 200 caracteres.';
      feedbackEl.style.display = 'block';
      comentarioInput?.focus();
      return;
    }
    if (resultado === 'observar' && !textoComentario) {
      feedbackEl.textContent = 'Escribe un comentario antes de registrar la observación.';
      feedbackEl.style.display = 'block';
      avisoRechazo('La observación requiere un comentario.', ROLES[rol].etiqueta);
      comentarioInput?.focus();
      return;
    }
    const r = revisarInforme(sitioSeleccionado(), resultado, textoComentario, destino);
    feedbackEl.style.display = 'block';
    if (!r.ok) {
      feedbackEl.textContent = `No se pudo registrar ${reviewHeadingSpan.textContent}: ${r.error}`;
      avisoRechazo(r.error, ROLES[rol].etiqueta);
      return;
    }
    const persistencia = await persistirRevision(sitioSeleccionado(), resultado, textoComentario, destino);
    if (!persistencia.ok) {
      feedbackEl.textContent = `El cambio quedó en la demo local, pero no se pudo sincronizar: ${persistencia.error}`;
      mostrarAviso({
        titulo: 'Guardado local',
        texto: esc(persistencia.error),
        detalle: 'La API demo no confirmó la persistencia.',
        tipo: 'error',
      });
      return;
    }
    feedbackEl.textContent = `${textoExito} ${reviewHeadingSpan.textContent}`;
    sincronizarFilas();
    avisoTransicion(r, ROLES[rol].etiqueta, persistencia.remote);
  };

  approveBtn?.addEventListener('click', e => {
    e.preventDefault();
    void revisar('aprobar', 'Aprobado internamente: el expediente queda listo para entrega al cliente.');
  });

  observeBtn?.addEventListener('click', e => {
    e.preventDefault();
    void revisar('observar', 'Observación registrada: el expediente pasa a «En corrección» y se deriva al responsable.');
  });
}
