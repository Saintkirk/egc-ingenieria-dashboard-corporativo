import {
  FASES_ESTADO, listarEstados, listarSitios, contarPorEstado,
  accionSiguiente, motivoBloqueo, requisitosSitio, indicesPorFase,
  reiniciarDemo, esVisitaFallida, EQUIPOS, DIBUJANTES, formatearMonto,
} from './store.js';
import { urlPara } from './roles.js';
import { chip, esc, mostrarAviso } from './ui.js';
import { renderAnaliticaEjecutivaHtml } from './analytics.js';
import { descargarCsvReporte } from './export-report.js';
import { abrirModalConfirmacion } from './modal.js';
import { actualizarNotificaciones } from './notifications.js';

const etiquetaFase = fase => FASES_ESTADO.find(item => item.id === fase)?.etiqueta ?? 'Sin fase';
const contarIndices = (conteo, indices) => indices.reduce((total, estado) => total + (conteo[estado] ?? 0), 0);
const mismoGrupo = (a, b) => Boolean(a) && a.length === b.length && b.every(index => a.includes(index));

export const normalizarTextoBusqueda = valor => String(valor ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/\s+/g, ' ')
  .trim();

export const indiceBusquedaSitio = sitio => normalizarTextoBusqueda([
  sitio?.id,
  sitio?.nemonico,
  sitio?.nombre,
  sitio?.comuna,
  sitio?.cliente,
  sitio?.tipo,
  sitio?.equipo,
  sitio?.responsable,
  sitio?.dibujante,
  sitio?.alternativa ? `alt ${sitio.alternativa}` : '',
].filter(Boolean).join(' '));

export function coincideBusquedaSitio(textoIndexado, consulta) {
  const limpio = normalizarTextoBusqueda(consulta);
  if (!limpio) return true;
  const base = typeof textoIndexado === 'string'
    ? normalizarTextoBusqueda(textoIndexado)
    : indiceBusquedaSitio(textoIndexado);
  return limpio.split(' ').every(termino => base.includes(termino));
}

export function coincideFiltroEquipo({ equipo = '', responsable = '' } = {}, filtro = '') {
  const raw = String(filtro ?? '').trim();
  const normalizado = normalizarTextoBusqueda(raw);
  if (!normalizado || normalizado === 'todos') return true;
  if (raw.startsWith('equipo:')) {
    return normalizarTextoBusqueda(equipo) === normalizarTextoBusqueda(raw.slice('equipo:'.length));
  }
  if (raw.startsWith('responsable:')) {
    return normalizarTextoBusqueda(responsable) === normalizarTextoBusqueda(raw.slice('responsable:'.length));
  }
  return normalizarTextoBusqueda(responsable) === normalizado || normalizarTextoBusqueda(equipo) === normalizado;
}

export function coincideFiltroCliente(cliente = '', filtro = '') {
  const normalizado = normalizarTextoBusqueda(filtro);
  if (!normalizado || normalizado === 'todos' || normalizado === 'entel y wom') return true;
  return normalizarTextoBusqueda(cliente) === normalizado;
}

export function parsearFechaPlazo(valor) {
  const texto = String(valor ?? '').trim();
  if (!texto) return null;
  let year; let month; let day;
  const iso = texto.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const dmy = texto.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (iso) {
    [, year, month, day] = iso.map(Number);
  } else if (dmy) {
    [, day, month, year] = dmy.map(Number);
  } else {
    return null;
  }
  const fecha = new Date(year, month - 1, day);
  if (fecha.getFullYear() !== year || fecha.getMonth() !== month - 1 || fecha.getDate() !== day) return null;
  return fecha;
}

export function fechaPlazoISO(valor) {
  const fecha = parsearFechaPlazo(valor);
  if (!fecha) return '';
  return [
    String(fecha.getFullYear()).padStart(4, '0'),
    String(fecha.getMonth() + 1).padStart(2, '0'),
    String(fecha.getDate()).padStart(2, '0'),
  ].join('-');
}

export function coincideFiltroPlazo(valorPlazo, filtro, referencia = new Date(), { atraso = false } = {}) {
  const modo = String(filtro ?? 'todos').trim().toLocaleLowerCase('es');
  if (!modo || modo === 'todos') return true;
  const fecha = parsearFechaPlazo(valorPlazo);
  if (!fecha) return modo === 'vencidos' ? Boolean(atraso) : false;

  const hoy = new Date(referencia.getFullYear(), referencia.getMonth(), referencia.getDate());
  if (modo === 'semana' || modo === 'esta semana') {
    const offsetLunes = (hoy.getDay() + 6) % 7;
    const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - offsetLunes);
    const fin = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + 6);
    return fecha >= inicio && fecha <= fin;
  }
  if (modo === 'mes' || modo === 'este mes') {
    return fecha.getFullYear() === hoy.getFullYear() && fecha.getMonth() === hoy.getMonth();
  }
  if (modo === 'proximos7' || modo === 'próximos 7 días') {
    const limite = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 7);
    return fecha >= hoy && fecha <= limite;
  }
  if (modo === 'vencidos') {
    return Boolean(atraso) || fecha < hoy;
  }
  return true;
}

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
    const fallida = esVisitaFallida(s);
    const cierreLabel = Number(s.estado) === 13
      ? 'Ciclo anulado'
      : fallida && Number(s.estado) === 12
        ? 'Facturado por visita fallida'
        : 'Ciclo completo';
    const avance = siguiente
      ? `<div class="advance-next"><span class="advance-label">Próxima acción</span><strong>${esc(siguiente.etiqueta)}</strong><small class="table-gate ${bloqueo ? 'is-blocked' : 'is-ready'}">${bloqueo ? esc(bloqueo) : 'Listo para avanzar'}</small></div>`
      : `<div class="advance-next"><span class="advance-label">Estado</span><strong>${cierreLabel}</strong></div>`;
    const responsableHtml = s.equipo && s.responsable !== s.equipo
      ? `<strong>${esc(s.responsable)}</strong><small class="row-team-meta">Cuadrilla: ${esc(s.equipo)}</small>`
      : `<strong>${esc(s.responsable)}</strong>`;
    return `
      <tr class="tracking-row" data-sitio="${esc(s.id)}" data-estado="${s.estado}" data-plazo="${esc(fechaPlazoISO(s.plazo))}" data-equipo="${esc(s.equipo ?? '')}" data-responsable="${esc(s.responsable ?? '')}" data-cliente="${esc(s.cliente ?? '')}" data-search="${esc(indiceBusquedaSitio(s))}">
        <td data-label="Sitio">${siteDetailLinkHtml(s, rol)}</td>
        <td data-label="Cliente">${esc(s.cliente)}</td>
        <td data-label="Tipo de visita">${esc(s.tipo)}</td>
        <td data-label="Estado">${chip(s.estado, { atraso: s.atraso, visitaFallida: fallida })}</td>
        <td data-label="Responsable" class="responsible-cell">${responsableHtml}</td>
        <td data-label="Control de avance" class="advance-cell"><div class="advance-count"><strong>${completos}/7</strong><span>Requisitos completos</span></div>${avance}</td>
        <td data-label="Plazo" title="Plazo: ${esc(s.plazo)}">${s.atraso ? `<span class="late">Plazo ${s.plazo.slice(0, 5)} atraso</span>` : `Plazo ${s.plazo.slice(0, 5)}`}</td>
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

  const execContainer = document.querySelector('[data-exec-content]');
  if (execContainer) {
    execContainer.innerHTML = renderAnaliticaEjecutivaHtml(sitios, rol);
  }

  const nuevoId = new URLSearchParams(location.search).get('nuevo');
  const nuevo = nuevoId && sitios.find(s => s.id === nuevoId);
  if (nuevo) {
    tbody.querySelector(`tr[data-sitio="${CSS.escape(nuevo.id)}"]`)?.classList.add('is-new');
    mostrarAviso({ titulo: `Sitio ${nuevo.id} · ${nuevo.nombre}`, texto: 'Asignación registrada en <b>Asignado</b>', detalle: 'Ya figura en la tabla y en el contador de estados · simulación sin backend' });
    history.replaceState(null, '', urlPara('panel.html', rol));
  }
  const status = document.querySelector('[data-panel-status]');
  if (status) status.textContent = `Panel actualizado: ${sitios.length} sitios, ${estados.length} estados y ${atrasados} atrasos.`;
  actualizarNotificaciones(rol);
  document.querySelector('main.content')?.setAttribute('aria-busy', 'false');
}

export function initPanelFlow(rol = 'jefe') {
  // El filtro separa cuadrilla asignada vs responsable actual usando el catálogo de equipos y dibujantes.
  const filtroEquipo = document.getElementById('filtro-equipo');
  if (filtroEquipo) {
    const optEquipos = EQUIPOS.map(nombre => `<option value="equipo:${esc(nombre)}">${esc(nombre)} (todos sus sitios)</option>`).join('');
    const optResponsables = [
      '<option value="responsable:Jefe de área">Jefe de área</option>',
      ...EQUIPOS.map(nombre => `<option value="responsable:${esc(nombre)}">${esc(nombre)} (en turno ahora)</option>`),
      ...DIBUJANTES.map(nombre => `<option value="responsable:${esc(nombre)}">${esc(nombre)}</option>`),
      '<option value="responsable:Revisor">Revisor</option>',
    ].join('');
    filtroEquipo.innerHTML = `<option value="todos">Todos</option><optgroup label="Cuadrilla asignada">${optEquipos}</optgroup><optgroup label="Responsable actual">${optResponsables}</optgroup>`;
  }
  renderizarPanel(rol);
  const kpis = [...document.querySelectorAll('.kpis-operativos .kpi')];
  const selects = [...document.querySelectorAll('.filtros select.in')];
  const searchInput = document.getElementById('filtro-busqueda');
  const timeline = document.querySelector('.workflow-timeline');
  const lateFilterButton = document.querySelector('[data-filter-late]');
  let activeGroupStates = null;
  let onlyLate = false;

  const applyPanelFilters = () => {
    const estadoSelect = document.getElementById('filtro-estado') ?? selects[0];
    const equipoSelect = document.getElementById('filtro-equipo') ?? selects[1];
    const clienteSelect = document.getElementById('filtro-cliente') ?? selects[2];
    const plazoSelect = document.getElementById('filtro-plazo') ?? selects[3];
    const searchVal = searchInput?.value ?? '';
    const estadoVal = estadoSelect?.value ?? '';
    const equipoVal = equipoSelect?.value ?? '';
    const clienteVal = clienteSelect?.value ?? '';
    const plazoVal = plazoSelect?.value ?? 'todos';
    const tbody = document.querySelector('table.res tbody');
    const filas = [...document.querySelectorAll('table.res tbody tr.tracking-row')];
    let visibles = 0;

    filas.forEach(tr => {
      const text = tr.textContent.toLowerCase();
      const isLateRow = Boolean(tr.querySelector('.late'));
      const matchBusqueda = coincideBusquedaSitio(tr.dataset.search ?? text, searchVal);
      const groupMatch = !activeGroupStates || activeGroupStates.includes(Number(tr.dataset.estado));
      const statusMatch = !estadoVal || Number(tr.dataset.estado) === Number(estadoVal);
      const matchEquipo = coincideFiltroEquipo({ equipo: tr.dataset.equipo, responsable: tr.dataset.responsable }, equipoVal);
      const matchCliente = coincideFiltroCliente(tr.dataset.cliente, clienteVal);
      const matchPlazo = coincideFiltroPlazo(tr.dataset.plazo, plazoVal, new Date(), { atraso: isLateRow });
      const mostrar = matchBusqueda && groupMatch && statusMatch && matchEquipo && matchCliente && matchPlazo && (!onlyLate || isLateRow);
      tr.style.display = mostrar ? '' : 'none';
      if (mostrar) visibles += 1;
    });

    const emptyRow = tbody?.querySelector('[data-empty-filter]');
    if (tbody) {
      if (visibles === 0 && !emptyRow) {
        tbody.insertAdjacentHTML(
          'beforeend',
          '<tr class="empty-filter-row" data-empty-filter><td colspan="8"><div class="empty-filter-content"><span>Ningún sitio coincide con los filtros seleccionados.</span><button class="btn g" type="button" data-clear-filters>Limpiar filtros</button></div></td></tr>',
        );
      } else if (visibles > 0 && emptyRow) {
        emptyRow.remove();
      }
    }

    const status = document.querySelector('[data-panel-status]');
    if (status) {
      status.textContent = `Mostrando ${visibles} de ${filas.length} sitios en seguimiento.`;
    }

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

  document.querySelector('table.res tbody')?.addEventListener('click', event => {
    if (!event.target.closest('[data-clear-filters]')) return;
    activeGroupStates = null;
    onlyLate = false;
    const estadoSelect = document.getElementById('filtro-estado');
    const equipoSelect = document.getElementById('filtro-equipo');
    const clienteSelect = document.getElementById('filtro-cliente');
    const plazoSelect = document.getElementById('filtro-plazo');
    if (searchInput) searchInput.value = '';
    if (estadoSelect) estadoSelect.value = '';
    if (equipoSelect) equipoSelect.selectedIndex = 0;
    if (clienteSelect) clienteSelect.selectedIndex = 0;
    if (plazoSelect) plazoSelect.value = 'todos';
    applyPanelFilters();
  });

  searchInput?.addEventListener('input', applyPanelFilters);
  searchInput?.addEventListener('search', applyPanelFilters);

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

  const obtenerSitiosVisibles = () => {
    const idsVisibles = new Set(
      [...document.querySelectorAll('table.res tbody tr.tracking-row')]
        .filter(tr => tr.style.display !== 'none')
        .map(tr => tr.dataset.sitio),
    );
    return listarSitios().filter(sitio => idsVisibles.has(sitio.id));
  };

  document.querySelector('[data-export-csv]')?.addEventListener('click', () => {
    const visibles = obtenerSitiosVisibles();
    if (!visibles.length) {
      mostrarAviso({
        titulo: 'Sin sitios para exportar',
        texto: 'Ajusta o limpia los filtros activos antes de descargar el reporte.',
        tipo: 'error',
      });
      return;
    }
    const { archivo, cantidad } = descargarCsvReporte(visibles, { rol });
    mostrarAviso({
      titulo: 'Reporte CSV descargado',
      texto: `Se exportaron <b>${cantidad}</b> ${cantidad === 1 ? 'sitio' : 'sitios'} en <b>${esc(archivo)}</b>.`,
      detalle: 'Formato UTF-8 con separador «;» listo para abrir directamente en Excel.',
    });
  });

  document.querySelector('[data-export-print]')?.addEventListener('click', () => {
    window.print();
  });

  document.querySelector('[data-reset-demo]')?.addEventListener('click', async () => {
    const confirmado = await abrirModalConfirmacion({
      titulo: 'Reiniciar datos de la demo',
      mensaje: '¿Deseas restablecer los sitios locales y restaurar los 15 estados originales del flujo?',
      detalle: 'Se perderán los cambios y etapas personalizadas guardadas en este navegador.',
      textoConfirmar: 'Sí, reiniciar demo',
      textoCancelar: 'Mantener datos',
    });
    if (!confirmado) return;
    reiniciarDemo();
    location.href = urlPara('panel.html', rol);
  });
}
