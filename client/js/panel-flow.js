import { ESTADOS, listarSitios, contarPorEstado, accionSiguiente, motivoBloqueo, requisitosSitio } from './store.js';
import { urlPara } from './roles.js';
import { chip, esc, mostrarAviso } from './ui.js';

const GRUPOS = { planificacion: [0, 1], terreno: [2, 3], produccion: [4, 5], revision: [6, 7, 8], cierre: [9, 10, 11, 12], excepciones: [13, 14] };
const estadosDelGrupo = nombre => GRUPOS[nombre] ?? [];
const contarGrupo = (conteo, estados) => estados.reduce((total, estado) => total + (conteo[estado] ?? 0), 0);
export const workflowStagesHtml = conteo => ESTADOS.map((nombre, index) => {
  const posicion = String(index + 1).padStart(2, '0');
  const cantidad = Number(conteo?.[index] ?? 0);
  const sitios = `${cantidad} ${cantidad === 1 ? 'sitio' : 'sitios'}`;
  const excepcion = index >= 13;
  return `<li class="workflow-stage${excepcion ? ' is-exception' : ''}${cantidad ? ' has-sites' : ''}" data-estado="${index}"><button class="workflow-stage-button" type="button" data-workflow-filter="${index}" aria-pressed="false" aria-label="Etapa ${posicion} de ${ESTADOS.length}: ${esc(nombre)}. ${excepcion ? 'Excepción. ' : ''}${sitios}. Filtrar por este estado."><span class="workflow-dot" aria-hidden="true">${posicion}</span><strong>${esc(nombre)}</strong><small>${excepcion ? 'Excepción · ' : ''}${sitios}</small></button></li>`;
}).join('');

// La tabla y los contadores salen del estado del demo: así reflejan las transiciones y los sitios nuevos
function renderizarPanel(rol) {
  const tbody = document.querySelector('table.res tbody');
  if (!tbody) return;
  tbody.innerHTML = listarSitios().map(s => {
    const requisitos = requisitosSitio(s);
    const completos = Object.values(requisitos).filter(Boolean).length;
    const siguiente = accionSiguiente(s);
    const bloqueo = siguiente ? motivoBloqueo(rol, s, siguiente) : null;
    const avance = siguiente
      ? `<div class="advance-next"><span class="advance-label">Próxima acción</span><strong>${esc(siguiente.etiqueta)}</strong><small class="table-gate ${bloqueo ? 'is-blocked' : 'is-ready'}">${bloqueo ? esc(bloqueo) : 'Listo para avanzar'}</small></div>`
      : '<div class="advance-next"><span class="advance-label">Estado</span><strong>Ciclo completo</strong></div>';
    return `
            <tr class="clic" data-sitio="${esc(s.id)}" data-estado="${s.estado}">
              <td><b>${esc(s.id)}</b> · ${esc(s.nombre)}</td>
              <td>${esc(s.cliente)}</td>
              <td>${esc(s.tipo)}</td>
              <td>${chip(s.estado, { atraso: s.atraso })}</td>
              <td>${esc(s.responsable)}</td>
              <td class="advance-cell"><div class="advance-count"><strong>${completos}/7</strong><span>Requisitos completos</span></div>${avance}</td>
              <td>${s.atraso ? `<span class="late">Plazo ${s.plazo.slice(0, 5)} atraso</span>` : `Plazo ${s.plazo.slice(0, 5)}`}</td>
            </tr>`;
  }).join('');
  tbody.querySelectorAll('tr.clic').forEach(tr => {
    const ir = () => { location.href = urlPara('detalle.html', rol, { sitio: tr.dataset.sitio }); };
    tr.addEventListener('click', ir);
    tr.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ir(); } });
  });

  const conteo = contarPorEstado();
  const cronologia = document.querySelector('.workflow-timeline');
  if (cronologia) cronologia.innerHTML = workflowStagesHtml(conteo);
  document.querySelectorAll('.kpis-operativos .kpi').forEach(kpi => { const grupo = kpi.dataset.group; const value = kpi.querySelector('b'); if (value) value.textContent = contarGrupo(conteo, estadosDelGrupo(grupo)); });

  const atrasados = listarSitios().filter(s => s.atraso).length;
  const totalSitios = conteo.reduce((total, cantidad) => total + cantidad, 0);
  const metricSites = document.getElementById('metric-sites');
  const metricLate = document.getElementById('metric-late');
  if (metricSites) metricSites.textContent = totalSitios;
  if (metricLate) metricLate.textContent = atrasados;
  const aviso = [...document.querySelectorAll('.filtros .warn')].find(el => el.textContent.toLowerCase().includes('atraso'));
  if (aviso) aviso.textContent = `${atrasados} ${atrasados === 1 ? 'sitio con atraso' : 'sitios con atraso'}`;

  // Cierre del flujo de «Nueva asignación»: el sitio recién guardado aparece resaltado
  const nuevoId = new URLSearchParams(location.search).get('nuevo');
  const nuevo = nuevoId && listarSitios().find(s => s.id === nuevoId);
  if (nuevo) {
    tbody.querySelector(`tr[data-sitio="${CSS.escape(nuevo.id)}"]`)?.classList.add('is-new');
    mostrarAviso({
      titulo: `Sitio ${nuevo.id} · ${nuevo.nombre}`,
      texto: 'Asignación registrada en <b>Recibido</b>',
      detalle: 'Ya figura en la tabla y en el contador de estados · simulación sin backend'
    });
    history.replaceState(null, '', urlPara('panel.html', rol));
  }
}

export function initPanelFlow(rol = 'jefe') {
  renderizarPanel(rol);
  const rows = [...document.querySelectorAll('table.res tbody tr')];
  const kpis = [...document.querySelectorAll('.kpis .kpi')];
  const selects = [...document.querySelectorAll('.filtros .in')];
  if (!rows.length) return;

  let activeEstadoFilter = '';
  let activeGroupStates = null;
  let onlyLate = false;

  const applyPanelFilters = () => {
    const [estadoSelect, equipoSelect, clienteSelect] = selects;
    const estadoVal = (activeEstadoFilter || estadoSelect?.value || '').toLowerCase();
    const equipoVal = (equipoSelect?.value || '').toLowerCase();
    const clienteVal = (clienteSelect?.value || '').toLowerCase();
    const estadosSeleccionados = activeGroupStates;

    rows.forEach(tr => {
      const text = tr.textContent.toLowerCase();
      const isLateRow = Boolean(tr.querySelector('.late'));
      const matchEstado = (!estadosSeleccionados || estadosSeleccionados.includes(Number(tr.dataset.estado))) && (!estadoVal || estadoVal.includes('todos') || text.includes(estadoVal));
      const matchEquipo = !equipoVal || equipoVal.includes('todos') || text.includes(equipoVal);
      const matchCliente = !clienteVal || clienteVal.includes('todos') || clienteVal.includes('entel y wom') || text.includes(clienteVal);
      const matchLate = !onlyLate || isLateRow;
      tr.style.display = (matchEstado && matchEquipo && matchCliente && matchLate) ? '' : 'none';
    });
    const estadoSeleccionado = ESTADOS.findIndex(nombre => nombre.toLowerCase() === (estadoVal || '').trim());
    timeline?.querySelectorAll('[data-workflow-filter]').forEach(button => {
      const seleccionado = !estadosSeleccionados && Number(button.dataset.workflowFilter) === estadoSeleccionado;
      button.setAttribute('aria-pressed', String(seleccionado));
      button.closest('.workflow-stage')?.classList.toggle('is-filtered', seleccionado);
    });
  };

  const timeline = document.querySelector('.workflow-timeline');
  timeline?.addEventListener('click', event => {
    const button = event.target.closest('[data-workflow-filter]');
    if (!button) return;
    const estado = ESTADOS[Number(button.dataset.workflowFilter)];
    const yaSeleccionado = button.getAttribute('aria-pressed') === 'true';
    activeEstadoFilter = '';
    activeGroupStates = null;
    kpis.forEach(el => { el.style.outline = ''; });
    if (selects[0]) selects[0].value = yaSeleccionado ? 'Todos' : estado;
    applyPanelFilters();
  });

  kpis.forEach(kpi => {
    kpi.style.cursor = 'pointer';
    kpi.addEventListener('click', () => {
      const groupStates = estadosDelGrupo(kpi.dataset.group);
      const sameGroup = activeGroupStates && groupStates.every(state => activeGroupStates.includes(state));
      activeGroupStates = sameGroup ? null : groupStates;
      activeEstadoFilter = '';
      onlyLate = false;
      if (selects[0]) selects[0].value = 'Todos';
      kpis.forEach(el => { el.style.outline = ''; });
      if (activeGroupStates) kpi.style.outline = '2px solid var(--azul)';
      applyPanelFilters();
    });
  });

  selects.forEach(sel => sel.addEventListener('change', () => {
    activeEstadoFilter = '';
    activeGroupStates = null;
    kpis.forEach(el => { el.style.outline = ''; });
    applyPanelFilters();
  }));

  const lateBadge = [...document.querySelectorAll('.filtros .warn')].find(el => el.textContent.toLowerCase().includes('atraso'));
  if (lateBadge) {
    lateBadge.style.cursor = 'pointer';
    lateBadge.title = 'Filtrar sitios con atraso';
    lateBadge.addEventListener('click', () => {
      onlyLate = !onlyLate;
      lateBadge.style.outline = onlyLate ? '2px solid var(--alerta)' : '';
      applyPanelFilters();
    });
  }
}
