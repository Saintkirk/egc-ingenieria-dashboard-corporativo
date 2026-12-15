// Analítica ejecutiva y visualizaciones operativas (solo Jefe de área).
import { obtenerEstadoOperativo, requisitosSitio } from './store.js';
import { esc } from './ui.js';

export const TARIFA_REFERENCIA_TIPO = {
  'TSS Nuevo': 480000,
  Survey: 360000,
  LVES: 290000,
  Drone: 240000,
};

export const formatoCLP = monto => {
  const valor = Number.isFinite(Number(monto)) ? Math.round(Number(monto)) : 0;
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(valor);
};

export const montoReferenciaSitio = sitio => {
  const facturado = Number(sitio?.facturacion?.monto ?? sitio?.montoFacturar);
  if (Number.isFinite(facturado) && facturado > 0) return facturado;
  const adjudicado = Number(sitio?.montoAdjudicado);
  if (Number.isFinite(adjudicado) && adjudicado > 0) return adjudicado;
  return TARIFA_REFERENCIA_TIPO[sitio?.tipo] ?? 300000;
};

export function calcularAnaliticaEjecutiva(sitios = []) {
  const lista = Array.isArray(sitios) ? sitios : [];
  let montoFacturado = 0;
  let sitiosFacturados = 0;
  let montoPorFacturar = 0;
  let sitiosActivosCartera = 0;
  let sitiosAnulados = 0;
  let sitiosFallidos = 0;
  let sitiosEvaluablesSla = 0;
  let sitiosEnPlazo = 0;
  let sumaAvanceRequisitos = 0;

  const clientesMapa = new Map([
    ['Entel', { nombre: 'Entel', cantidad: 0, monto: 0 }],
    ['WOM', { nombre: 'WOM', cantidad: 0, monto: 0 }],
  ]);

  const tiposOrden = ['TSS Nuevo', 'Survey', 'LVES', 'Drone'];
  const tiposMapa = new Map(tiposOrden.map(tipo => [tipo, { tipo, cantidad: 0 }]));

  const equiposMapa = new Map([
    ['Equipo A', { equipo: 'Equipo A', total: 0, atrasados: 0, fechas: new Map() }],
    ['Equipo B', { equipo: 'Equipo B', total: 0, atrasados: 0, fechas: new Map() }],
  ]);

  lista.forEach(sitio => {
    const estado = obtenerEstadoOperativo(sitio);
    const monto = montoReferenciaSitio(sitio);

    if (estado === 12) {
      montoFacturado += monto;
      sitiosFacturados += 1;
    } else if (estado === 13) {
      sitiosAnulados += 1;
    } else {
      if (estado === 14) sitiosFallidos += 1;
      montoPorFacturar += monto;
      sitiosActivosCartera += 1;
    }

    if (estado !== 13) {
      sitiosEvaluablesSla += 1;
      if (!sitio.atraso) sitiosEnPlazo += 1;
    }

    const req = requisitosSitio(sitio);
    const vals = Object.values(req);
    const ratio = vals.length ? vals.filter(Boolean).length / vals.length : 0;
    sumaAvanceRequisitos += ratio;

    const clienteClave = sitio.cliente === 'Entel' ? 'Entel' : sitio.cliente === 'WOM' ? 'WOM' : (sitio.cliente || 'Otro');
    if (!clientesMapa.has(clienteClave)) clientesMapa.set(clienteClave, { nombre: clienteClave, cantidad: 0, monto: 0 });
    const c = clientesMapa.get(clienteClave);
    c.cantidad += 1;
    if (estado !== 13) c.monto += monto;

    if (sitio.tipo) {
      if (!tiposMapa.has(sitio.tipo)) tiposMapa.set(sitio.tipo, { tipo: sitio.tipo, cantidad: 0 });
      tiposMapa.get(sitio.tipo).cantidad += 1;
    }

    const equipoClave = sitio.equipo || 'Sin equipo';
    if (!equiposMapa.has(equipoClave)) equiposMapa.set(equipoClave, { equipo: equipoClave, total: 0, atrasados: 0, fechas: new Map() });
    const eq = equiposMapa.get(equipoClave);
    if (estado !== 13) {
      eq.total += 1;
      if (sitio.atraso) eq.atrasados += 1;
      if (sitio.visitaProgramada) {
        eq.fechas.set(sitio.visitaProgramada, (eq.fechas.get(sitio.visitaProgramada) ?? 0) + 1);
      }
    }
  });

  const total = lista.length;
  const cumplimientoSla = sitiosEvaluablesSla ? Math.round((sitiosEnPlazo / sitiosEvaluablesSla) * 100) : 100;
  const avancePromedio = total ? Math.round((sumaAvanceRequisitos / total) * 100) : 0;

  const porCliente = [...clientesMapa.values()].map(item => ({
    ...item,
    porcentaje: total ? Math.round((item.cantidad / total) * 100) : 0,
  }));

  const porTipo = [...tiposMapa.values()].map(item => ({
    ...item,
    porcentaje: total ? Math.round((item.cantidad / total) * 100) : 0,
  }));

  const porEquipo = [...equiposMapa.values()].map(item => {
    const picoDiario = item.fechas.size ? Math.max(...item.fechas.values()) : 0;
    return {
      equipo: item.equipo,
      total: item.total,
      atrasados: item.atrasados,
      picoDiario,
      porcentaje: total ? Math.round((item.total / total) * 100) : 0,
    };
  });

  return {
    total,
    montoFacturado,
    sitiosFacturados,
    montoPorFacturar,
    sitiosActivosCartera,
    sitiosAnulados,
    sitiosFallidos,
    sitiosEvaluablesSla,
    sitiosEnPlazo,
    cumplimientoSla,
    avancePromedio,
    porCliente,
    porTipo,
    porEquipo,
  };
}

const COLORES_TIPO = {
  'TSS Nuevo': 'var(--phase-planificacion, #1d4ed8)',
  Survey: 'var(--phase-terreno, #0f766e)',
  LVES: 'var(--phase-produccion, #b45309)',
  Drone: 'var(--phase-revision, #6d28d9)',
};

const COLORES_CLIENTE = {
  Entel: '#2563eb',
  WOM: '#7c3aed',
};

export function renderAnaliticaEjecutivaHtml(sitios = [], rol = 'jefe') {
  if (rol !== 'jefe') return '';
  const data = calcularAnaliticaEjecutiva(sitios);
  const slaClase = data.cumplimientoSla >= 80 ? 'is-good' : data.cumplimientoSla >= 55 ? 'is-warn' : 'is-bad';

  // Gráfico donut SVG para distribución de clientes
  const radio = 42;
  const circunferencia = 2 * Math.PI * radio;
  let offset = 0;
  const segmentosSvg = data.porCliente.filter(c => c.cantidad > 0).map(cliente => {
    const fraccion = data.total ? cliente.cantidad / data.total : 0;
    const largo = fraccion * circunferencia;
    const trazo = `<circle class="exec-donut-segment" cx="56" cy="56" r="${radio}" fill="none" stroke="${COLORES_CLIENTE[cliente.nombre] ?? '#0f766e'}" stroke-width="14" stroke-dasharray="${largo.toFixed(2)} ${(circunferencia - largo).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"></circle>`;
    offset += largo;
    return trazo;
  }).join('');

  const leyendaClientes = data.porCliente.map(cliente => `
    <li class="exec-legend-item">
      <span class="exec-legend-dot" style="background:${COLORES_CLIENTE[cliente.nombre] ?? '#0f766e'}"></span>
      <div class="exec-legend-copy">
        <strong>${esc(cliente.nombre)}</strong>
        <small>${cliente.cantidad} ${cliente.cantidad === 1 ? 'sitio' : 'sitios'} (${cliente.porcentaje}%) · ${esc(formatoCLP(cliente.monto))}</small>
      </div>
    </li>`).join('');

  const barrasTipos = data.porTipo.map(item => `
    <div class="exec-bar-row">
      <div class="exec-bar-label">
        <span>${esc(item.tipo)}</span>
        <strong>${item.cantidad} <small>(${item.porcentaje}%)</small></strong>
      </div>
      <div class="exec-bar-track" aria-hidden="true">
        <span class="exec-bar-fill" style="width:${item.porcentaje}%;background:${COLORES_TIPO[item.tipo] ?? 'var(--egc-blue)'}"></span>
      </div>
    </div>`).join('');

  const cargaEquipos = data.porEquipo.map(eq => `
    <div class="exec-team-card">
      <div class="exec-team-head">
        <strong>${esc(eq.equipo)}</strong>
        <span class="exec-team-pill">${eq.total} ${eq.total === 1 ? 'sitio' : 'sitios'}</span>
      </div>
      <div class="exec-bar-track" aria-hidden="true">
        <span class="exec-bar-fill" style="width:${eq.porcentaje}%;background:${eq.equipo === 'Equipo A' ? '#0f766e' : '#0284c7'}"></span>
      </div>
      <div class="exec-team-meta">
        <span>${eq.atrasados} ${eq.atrasados === 1 ? 'atrasado' : 'atrasados'}</span>
        <span>Máx. ${eq.picoDiario} ${eq.picoDiario === 1 ? 'visita/día' : 'visitas/día'}</span>
      </div>
    </div>`).join('');

  return `
    <div class="exec-kpis" aria-label="Indicadores financieros y de cumplimiento">
      <article class="exec-kpi exec-kpi--billed">
        <span class="exec-kpi-label">Facturado (CLP)</span>
        <strong data-exec-billed>${esc(formatoCLP(data.montoFacturado))}</strong>
        <small>${data.sitiosFacturados} ${data.sitiosFacturados === 1 ? 'sitio cerrado' : 'sitios cerrados'}</small>
      </article>
      <article class="exec-kpi exec-kpi--pipeline">
        <span class="exec-kpi-label">Por facturar / En curso</span>
        <strong data-exec-pipeline>${esc(formatoCLP(data.montoPorFacturar))}</strong>
        <small>${data.sitiosActivosCartera} ${data.sitiosActivosCartera === 1 ? 'sitio en cartera' : 'sitios en cartera'}</small>
      </article>
      <article class="exec-kpi exec-kpi--sla ${slaClase}">
        <span class="exec-kpi-label">Cumplimiento en plazo</span>
        <strong data-exec-sla>${data.cumplimientoSla}%</strong>
        <small>${data.sitiosEnPlazo} de ${data.sitiosEvaluablesSla} sitios vigentes en plazo</small>
      </article>
      <article class="exec-kpi exec-kpi--progress">
        <span class="exec-kpi-label">Avance de entregables</span>
        <strong data-exec-progress>${data.avancePromedio}%</strong>
        <small>Promedio de requisitos completos por expediente</small>
      </article>
    </div>

    <div class="exec-charts">
      <article class="exec-chart-card">
        <h3>Distribución por cliente</h3>
        <div class="exec-donut-layout">
          <div class="exec-donut-wrap">
            <svg viewBox="0 0 112 112" class="exec-donut" role="img" aria-label="Distribución de sitios entre Entel y WOM">
              <circle class="exec-donut-bg" cx="56" cy="56" r="${radio}" fill="none" stroke-width="14"></circle>
              ${segmentosSvg}
            </svg>
            <div class="exec-donut-center">
              <b>${data.total}</b>
              <span>sitios</span>
            </div>
          </div>
          <ul class="exec-legend">${leyendaClientes}</ul>
        </div>
      </article>

      <article class="exec-chart-card">
        <h3>Mix por tipo de visita</h3>
        <div class="exec-bars">${barrasTipos}</div>
      </article>

      <article class="exec-chart-card">
        <h3>Carga operativa por cuadrilla</h3>
        <div class="exec-teams">${cargaEquipos}</div>
        <p class="exec-footnote">La programación admite múltiples visitas por cuadrilla en un mismo día sin bloqueo.</p>
      </article>
    </div>`;
}
