import {
  FASES_ESTADO, listarEstados, listarSitios, contarPorEstado,
  accionSiguiente, motivoBloqueo, requisitosSitio, indicesPorFase,
  reiniciarDemo, EQUIPOS, DIBUJANTES, formatearMonto,
} from './store.js';
import { urlPara } from './roles.js';
import { chip, esc, mostrarAviso } from './ui.js';

const etiquetaFase = fase => FASES_ESTADO.find(item => item.id === fase)?.etiqueta ?? 'Sin fase';
const contarIndices = (conteo, indices) => indices.reduce((total, estado) => total + (conteo[estado] ?? 0), 0);
const mismoGrupo = (a, b) => Boolean(a) && a.length === b.length && b.every(index => a.includes(index));

export const siteDetailLinkHtml = (site, rol) => {
  const id = esc(site.id);
  const nombre = esc(site.nombre);
  const href = esc(urlPara('detalle.html', rol, { sitio: site.id }));
  return `<a class="tracking-site-link" href="${href}" aria-label="Abrir detalle del sitio ${id}: ${nombre}"><b>${id}</b> · ${nombre}</a>`;
};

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
      <tr class="tracking-row" data-sitio="${esc(s.id)}" data-estado="${s.estado}">
        <td data-label="Sitio">${siteDetailLinkHtml(s, rol)}</td>
        <td data-label="Cliente">${esc(s.cliente)}</td>
        <td data-label="Tipo de visita">${esc(s.tipo)}</td>
        <td data-label="Estado">${chip(s.estado, { atraso: s.atraso })}</td>
        <td data-label="Responsable">${esc(s.responsable)}</td>
        <td data-label="Control de avance" class="advance-cell"><div class="advance-count"><strong>${completos}/7</strong><span>Requisitos completos</span></div>${avance}</td>
        <td data-label="Plazo">${s.atraso ? `<span class="late">Plazo ${s.plazo.slice(0, 5)} atraso</span>` : `Plazo ${s.plazo.slice(0, 5)}`}</td>
        <td data-label="Monto a facturar">${Number(s.montoFacturar) > 0 ? esc(formatearMonto(s.montoFacturar)) : '<span class="text-muted">Sin monto</span>'}</td>
      </tr>`;
  }).join('');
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
  const aviso = document.querySelector('[data-filter-late]');
  if (aviso) aviso.textContent = `${atrasados} ${atrasados === 1 ? 'sitio con atraso' : 'sitios con atraso'}`;

  const nuevoId = new URLSearchParams(location.search).get('nuevo');
  const nuevo = nuevoId && sitios.find(s => s.id === nuevoId);
  if (nuevo) {
    tbody.querySelector(`tr[data-sitio="${CSS.escape(nuevo.id)}"]`)?.classList.add('is-new');
    mostrarAviso({ titulo: `Sitio ${nuevo.id} · ${nuevo.nombre}`, texto: 'Asignación registrada en <b>Asignado</b>', detalle: 'Ya figura en la tabla y en el contador de estados · simulación sin backend' });
    history.replaceState(null, '', urlPara('panel.html', rol));
  }
  const status = document.querySelector('[data-panel-status]');
  if (status) status.textContent = `Panel actualizado: ${sitios.length} sitios, ${estados.length} estados y ${atrasados} atrasos.`;
  document.querySelector('main.content')?.setAttribute('aria-busy', 'false');
}

export function initPanelFlow(rol = 'jefe') {
  // El filtro de responsable sale del catálogo de equipos y dibujantes.
  const filtroEquipo = document.getElementById('filtro-equipo');
  if (filtroEquipo) filtroEquipo.innerHTML = ['Todos', ...EQUIPOS, ...DIBUJANTES, 'Revisor'].map(nombre => `<option>${esc(nombre)}</option>`).join('');
  renderizarPanel(rol);
  const kpis = [...document.querySelectorAll('.kpis-operativos .kpi')];
  const selects = [...document.querySelectorAll('.filtros .in')];
  const timeline = document.querySelector('.workflow-timeline');
  const lateFilterButton = document.querySelector('[data-filter-late]');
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
    kpis.forEach(kpi => {
      const selected = mismoGrupo(activeGroupStates, indicesPorFase(kpi.dataset.group));
      kpi.setAttribute('aria-pressed', String(selected));
    });
    lateFilterButton?.setAttribute('aria-pressed', String(onlyLate));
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
    if (selects[0]) selects[0].value = yaSeleccionado ? '' : index;
    applyPanelFilters();
  });

  kpis.forEach(kpi => {
    kpi.addEventListener('click', () => {
      const groupStates = indicesPorFase(kpi.dataset.group);
      activeGroupStates = mismoGrupo(activeGroupStates, groupStates) ? null : groupStates;
      onlyLate = false;
      if (selects[0]) selects[0].value = '';
      applyPanelFilters();
    });
  });

  selects.forEach(select => select.addEventListener('change', () => {
    activeGroupStates = null;
    applyPanelFilters();
  }));

  lateFilterButton?.addEventListener('click', () => { onlyLate = !onlyLate; applyPanelFilters(); });

  document.querySelector('[data-reset-demo]')?.addEventListener('click', () => {
    if (!window.confirm('¿Reiniciar los datos locales de la demo y restaurar los 15 estados originales?')) return;
    reiniciarDemo();
    location.href = urlPara('panel.html', rol);
  });
}
