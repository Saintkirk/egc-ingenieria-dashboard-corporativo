import {
  FASES_ESTADO, ROLES_ESTADO, listarEstados, listarSitios, contarPorEstado,
  accionSiguiente, motivoBloqueo, requisitosSitio, indicesPorFase,
  crearEstadoPersonalizado, reiniciarDemo,
} from './store.js';
import { urlPara } from './roles.js';
import { chip, esc, mostrarAviso } from './ui.js';

const etiquetaFase = fase => FASES_ESTADO.find(item => item.id === fase)?.etiqueta ?? 'Sin fase';
const contarIndices = (conteo, indices) => indices.reduce((total, estado) => total + (conteo[estado] ?? 0), 0);

export const workflowStagesHtml = conteo => {
  const estados = listarEstados();
  return estados.map(estado => {
    const posicion = String(estado.posicion).padStart(2, '0');
    const cantidad = Number(conteo?.[estado.index] ?? 0);
    const sitios = `${cantidad} ${cantidad === 1 ? 'sitio' : 'sitios'}`;
    const excepcion = estado.fase === 'excepciones';
    const subtitulo = estado.subtitulo ? `<small class="workflow-subtitle">${esc(estado.subtitulo)}</small>` : '';
    const resumenFase = excepcion ? 'Excepción' : etiquetaFase(estado.fase);
    return `<li class="workflow-stage${excepcion ? ' is-exception' : ''}${cantidad ? ' has-sites' : ''}" data-estado="${estado.index}" data-fase="${estado.fase}"><button class="workflow-stage-button" type="button" data-workflow-filter="${estado.index}" aria-pressed="false" aria-label="Etapa ${posicion} de ${estados.length}: ${esc(estado.nombre)}. Fase ${esc(etiquetaFase(estado.fase))}. ${sitios}. Filtrar por este estado."><span class="workflow-dot" aria-hidden="true">${posicion}</span><strong>${esc(estado.nombre)}</strong>${subtitulo}<small>${esc(resumenFase)} · ${sitios}</small></button></li>`;
  }).join('');
};

function renderizarControlesEstados() {
  const estados = listarEstados();
  const filtro = document.getElementById('filtro-estado');
  if (filtro) {
    const seleccionado = filtro.value;
    filtro.innerHTML = `<option value="">Todos</option>${estados.map(estado => `<option value="${estado.index}">${esc(estado.nombre)}</option>`).join('')}`;
    if ([...filtro.options].some(option => option.value === seleccionado)) filtro.value = seleccionado;
  }
  const insertarDespues = document.getElementById('estado-despues');
  if (insertarDespues) insertarDespues.innerHTML = `<option value="">Selecciona una etapa…</option>${estados.map(estado => {
    const terminal = estado.id === 'base-14';
    return `<option value="${estado.index}"${terminal ? ' disabled title="Etapa terminal; no tiene continuación"' : ''}>${String(estado.posicion).padStart(2, '0')} · ${esc(estado.nombre)}${terminal ? ' · terminal' : ''}</option>`;
  }).join('')}`;
  const lista = document.querySelector('[data-workflow-state-list]');
  if (lista) lista.innerHTML = estados.map(estado => `<li><span class="configured-state-order">${String(estado.posicion).padStart(2, '0')}</span><span class="configured-state-copy"><b>${esc(estado.nombre)}</b>${estado.subtitulo ? `<small>${esc(estado.subtitulo)}</small>` : ''}</span><span class="configured-state-meta">${esc(etiquetaFase(estado.fase))}${estado.personalizado ? ` · ${esc(ROLES_ESTADO[estado.responsableRol])}` : ''}</span></li>`).join('');
  const metric = document.getElementById('metric-states');
  if (metric) metric.textContent = String(estados.length);
  const copy = document.querySelector('[data-state-count-copy]');
  if (copy) copy.textContent = `${estados.length} ${estados.length === 1 ? 'estado' : 'estados'}`;
}

// La tabla y los contadores salen del estado de la demo y del catálogo configurado.
function renderizarPanel(rol) {
  const tbody = document.querySelector('table.res tbody');
  if (!tbody) return;
  const sitios = listarSitios();
  tbody.innerHTML = sitios.map(s => {
    const requisitos = requisitosSitio(s);
    const completos = Object.values(requisitos).filter(Boolean).length;
    const siguiente = accionSiguiente(s);
    const bloqueo = siguiente ? motivoBloqueo(rol, s, siguiente) : null;
    const avance = siguiente
      ? `<div class="advance-next"><span class="advance-label">Próxima acción</span><strong>${esc(siguiente.etiqueta)}</strong><small class="table-gate ${bloqueo ? 'is-blocked' : 'is-ready'}">${bloqueo ? esc(bloqueo) : 'Listo para avanzar'}</small></div>`
      : '<div class="advance-next"><span class="advance-label">Estado</span><strong>Ciclo completo</strong></div>';
    return `
      <tr class="clic" data-sitio="${esc(s.id)}" data-estado="${s.estado}" tabindex="0">
        <td data-label="Sitio"><b>${esc(s.id)}</b> · ${esc(s.nombre)}</td>
        <td data-label="Cliente">${esc(s.cliente)}</td>
        <td data-label="Tipo de visita">${esc(s.tipo)}</td>
        <td data-label="Estado">${chip(s.estado, { atraso: s.atraso })}</td>
        <td data-label="Responsable">${esc(s.responsable)}</td>
        <td data-label="Control de avance" class="advance-cell"><div class="advance-count"><strong>${completos}/7</strong><span>Requisitos completos</span></div>${avance}</td>
        <td data-label="Plazo">${s.atraso ? `<span class="late">Plazo ${s.plazo.slice(0, 5)} atraso</span>` : `Plazo ${s.plazo.slice(0, 5)}`}</td>
      </tr>`;
  }).join('');
  tbody.querySelectorAll('tr.clic').forEach(tr => {
    const ir = () => { location.href = urlPara('detalle.html', rol, { sitio: tr.dataset.sitio }); };
    tr.addEventListener('click', ir);
    tr.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); ir(); } });
  });

  const conteo = contarPorEstado();
  const estados = listarEstados();
  const cronologia = document.querySelector('.workflow-timeline');
  if (cronologia) cronologia.innerHTML = workflowStagesHtml(conteo);
  document.querySelectorAll('.kpis-operativos .kpi').forEach(kpi => {
    const fase = kpi.dataset.group;
    const indices = indicesPorFase(fase);
    const value = kpi.querySelector('b');
    const small = kpi.querySelector('small');
    if (value) value.textContent = String(contarIndices(conteo, indices));
    if (small) {
      const faseStates = estados.filter(estado => estado.fase === fase);
      const visibleNames = faseStates.slice(0, 3).map(estado => estado.nombre);
      small.textContent = `${faseStates.length} ${faseStates.length === 1 ? 'etapa' : 'etapas'} · ${visibleNames.join(' · ')}${faseStates.length > 3 ? ` · +${faseStates.length - 3}` : ''}`;
    }
  });
  renderizarControlesEstados();

  const atrasados = sitios.filter(s => s.atraso).length;
  const metricSites = document.getElementById('metric-sites');
  const metricLate = document.getElementById('metric-late');
  if (metricSites) metricSites.textContent = String(sitios.length);
  if (metricLate) metricLate.textContent = String(atrasados);
  const aviso = [...document.querySelectorAll('.filtros .warn')].find(el => el.textContent.toLowerCase().includes('atraso'));
  if (aviso) aviso.textContent = `${atrasados} ${atrasados === 1 ? 'sitio con atraso' : 'sitios con atraso'}`;

  const nuevoId = new URLSearchParams(location.search).get('nuevo');
  const nuevo = nuevoId && sitios.find(s => s.id === nuevoId);
  if (nuevo) {
    tbody.querySelector(`tr[data-sitio="${CSS.escape(nuevo.id)}"]`)?.classList.add('is-new');
    mostrarAviso({ titulo: `Sitio ${nuevo.id} · ${nuevo.nombre}`, texto: 'Asignación registrada en <b>Recibido</b>', detalle: 'Ya figura en la tabla y en el contador de estados · simulación sin backend' });
    history.replaceState(null, '', urlPara('panel.html', rol));
  }
}

export function initPanelFlow(rol = 'jefe') {
  renderizarPanel(rol);
  const kpis = [...document.querySelectorAll('.kpis-operativos .kpi')];
  const selects = [...document.querySelectorAll('.filtros .in')];
  const timeline = document.querySelector('.workflow-timeline');
  let activeGroupStates = null;
  let onlyLate = false;

  const applyPanelFilters = () => {
    const [estadoSelect, equipoSelect, clienteSelect] = selects;
    const estadoVal = estadoSelect?.value ?? '';
    const equipoVal = (equipoSelect?.value || '').toLowerCase();
    const clienteVal = (clienteSelect?.value || '').toLowerCase();
    document.querySelectorAll('table.res tbody tr').forEach(tr => {
      const text = tr.textContent.toLowerCase();
      const isLateRow = Boolean(tr.querySelector('.late'));
      const groupMatch = !activeGroupStates || activeGroupStates.includes(Number(tr.dataset.estado));
      const statusMatch = !estadoVal || Number(tr.dataset.estado) === Number(estadoVal);
      const matchEquipo = !equipoVal || equipoVal.includes('todos') || text.includes(equipoVal);
      const matchCliente = !clienteVal || clienteVal.includes('todos') || clienteVal.includes('entel y wom') || text.includes(clienteVal);
      tr.style.display = (groupMatch && statusMatch && matchEquipo && matchCliente && (!onlyLate || isLateRow)) ? '' : 'none';
    });
    timeline?.querySelectorAll('[data-workflow-filter]').forEach(button => {
      const seleccionado = !activeGroupStates && estadoVal !== '' && Number(button.dataset.workflowFilter) === Number(estadoVal);
      button.setAttribute('aria-pressed', String(seleccionado));
      button.closest('.workflow-stage')?.classList.toggle('is-filtered', seleccionado);
    });
  };

  timeline?.addEventListener('click', event => {
    const button = event.target.closest('[data-workflow-filter]');
    if (!button) return;
    const index = button.dataset.workflowFilter;
    const yaSeleccionado = button.getAttribute('aria-pressed') === 'true';
    activeGroupStates = null;
    kpis.forEach(element => { element.style.outline = ''; });
    if (selects[0]) selects[0].value = yaSeleccionado ? '' : index;
    applyPanelFilters();
  });

  kpis.forEach(kpi => {
    kpi.style.cursor = 'pointer';
    kpi.addEventListener('click', () => {
      const groupStates = indicesPorFase(kpi.dataset.group);
      const sameGroup = activeGroupStates && groupStates.length === activeGroupStates.length && groupStates.every(state => activeGroupStates.includes(state));
      activeGroupStates = sameGroup ? null : groupStates;
      onlyLate = false;
      if (selects[0]) selects[0].value = '';
      kpis.forEach(element => { element.style.outline = ''; });
      if (activeGroupStates) kpi.style.outline = '2px solid var(--azul)';
      applyPanelFilters();
    });
  });

  selects.forEach(select => select.addEventListener('change', () => {
    activeGroupStates = null;
    kpis.forEach(element => { element.style.outline = ''; });
    applyPanelFilters();
  }));

  const lateBadge = [...document.querySelectorAll('.filtros .warn')].find(el => el.textContent.toLowerCase().includes('atraso'));
  if (lateBadge) {
    lateBadge.style.cursor = 'pointer';
    lateBadge.title = 'Filtrar sitios con atraso';
    lateBadge.addEventListener('click', () => { onlyLate = !onlyLate; lateBadge.style.outline = onlyLate ? '2px solid var(--alerta)' : ''; applyPanelFilters(); });
  }

  const form = document.getElementById('form-estado-operativo');
  const message = document.querySelector('[data-state-form-message]');
  form?.addEventListener('submit', event => {
    event.preventDefault();
    const formData = new FormData(form);
    const result = crearEstadoPersonalizado({
      nombre: formData.get('nombre'), fase: formData.get('fase'), despuesDe: formData.get('despuesDe'),
      responsableRol: formData.get('responsableRol'), subtitulo: formData.get('subtitulo'),
    }, rol);
    if (!result.ok) {
      if (message) { message.textContent = result.error; message.dataset.type = 'error'; }
      form.querySelector(`[name="${result.error.includes('nombre') ? 'nombre' : 'fase'}"]`)?.focus();
      return;
    }
    form.reset();
    renderizarPanel(rol);
    applyPanelFilters();
    if (message) { message.textContent = `Estado «${result.estado.nombre}» creado como etapa ${String(result.estado.posicion).padStart(2, '0')}. Responsable: ${ROLES_ESTADO[result.estado.responsableRol]}.`; message.dataset.type = 'success'; }
    mostrarAviso({ titulo: 'Estado operativo creado', texto: `<b>${esc(result.estado.nombre)}</b> quedó en el flujo.`, detalle: `Fase ${esc(etiquetaFase(result.estado.fase))} · ${ROLES_ESTADO[result.estado.responsableRol]} avanza desde esta etapa.` });
  });

  document.querySelector('[data-reset-demo]')?.addEventListener('click', () => {
    if (!window.confirm('¿Reiniciar los datos locales de la demo y restaurar los 15 estados originales?')) return;
    reiniciarDemo();
    location.href = urlPara('panel.html', rol);
  });
}
