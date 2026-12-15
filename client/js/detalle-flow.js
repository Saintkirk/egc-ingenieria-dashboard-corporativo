import {
  ESTADOS, ACTORES, listarEstados, listarSitios, obtenerSitio, obtenerEstadoOperativo, obtenerEquipoTerrenoActivo,
  accionSiguiente, accionesAlternativas, motivoBloqueo, esPropio, aplicarAccion, registrarEvidencia, requisitosSitio,
  esVisitaFallida, puedeRevertirVisitaFallida, revertirVisitaFallida, tiempoRestanteReversionFallida,
} from './store.js';
import { ROLES, urlPara } from './roles.js';
import { esc, chip, checklistHtml, avisoTransicion, avisoRechazo, mostrarAviso, mostrarAccesoDenegado } from './ui.js';
import { abrirModalArchivos, abrirModalConfirmacion, abrirModalEvidencia, abrirModalMotivo, abrirModalValidacionRf } from './modal.js';
import { formatoCLP } from './analytics.js';
import { actualizarNotificaciones } from './notifications.js';

const sitioPorDefecto = rol => {
  const propios = listarSitios().filter(s => esPropio(rol, s));
  return propios[0]?.id ?? null;
};

export const selectorSitiosHtml = (sitios, sitioActivoId, rol = 'jefe') => {
  const titulo = rol === 'terreno'
    ? `Sitios de ${obtenerEquipoTerrenoActivo()} (${sitios.length})`
    : `Sitios disponibles (${sitios.length})`;
  const tarjetas = sitios.map(s => {
    const activo = s.id === sitioActivoId;
    return `<button type="button" class="site-picker-card${activo ? ' is-active' : ''}" data-pick-site="${esc(s.id)}" aria-pressed="${activo}">
      <div class="site-picker-head">
        <strong>${esc(s.id)} · ${esc(s.nombre)}</strong>
        <span class="site-picker-client">${esc(s.cliente)}</span>
      </div>
      <small class="site-picker-meta">${esc(s.tipo)} · ${esc(s.comuna || 'Sin comuna')}</small>
      <div class="site-picker-chip">${chip(s.estado, { atraso: s.atraso, visitaFallida: esVisitaFallida(s) })}</div>
    </button>`;
  }).join('');
  return `<div class="site-picker-bar">
    <div>
      <b>${esc(titulo)}</b>
      <p class="review-muted-note">Selecciona cualquier sitio para inspeccionar su expediente, evidencias e historial o ejecutar acciones.</p>
    </div>
    <input type="search" class="in site-picker-search" data-site-picker-search placeholder="Filtrar sitio por código, nombre o cliente…" autocomplete="off" aria-label="Filtrar sitios disponibles">
  </div>
  <div class="site-picker-grid" data-site-picker-grid>${tarjetas}</div>`;
};

export const pasosHtml = sitio => {
  const estados = listarEstados();
  const estadoActual = estados.find(estado => estado.index === Number(sitio.estado));
  const posicionActual = estadoActual?.posicion ?? 1;
  const recorridos = new Set((sitio.historial ?? []).map(item => item.estado).filter(estado => estado !== null && estado !== undefined).map(Number).filter(estado => Number.isInteger(estado) && estado >= 0 && estado < ESTADOS.length));
  return estados.map(estado => {
    const posicion = String(estado.posicion).padStart(2, '0');
    const hecho = recorridos.has(estado.index) && estado.index !== sitio.estado && (estado.posicion < posicionActual || (sitio.estado === 6 && estado.index === 7));
    const activo = estado.index === sitio.estado;
    const subtitulo = estado.subtitulo ? `<small class="step-subtitle">${esc(estado.subtitulo)}</small>` : '';
    const marca = hecho ? `<i class="h" aria-hidden="true">${posicion}</i><span>${esc(estado.nombre)}</span>${subtitulo}` : activo ? `<i class="a" aria-hidden="true">${posicion}</i><b>${esc(estado.nombre)}</b>${subtitulo}` : `<i aria-hidden="true">${posicion}</i><span>${esc(estado.nombre)}</span>${subtitulo}`;
    const clase = hecho ? 'class="done" ' : activo ? 'class="is-current" ' : '';
    const atributos = `${clase}role="listitem" data-step="${estado.posicion}" aria-label="Etapa ${posicion} de ${estados.length}: ${esc(estado.nombre)}"${activo ? ' aria-current="step"' : ''} data-estado="${estado.index}"`;
    return `<div ${atributos}>${marca}</div>`;
  }).join('');
};

const EVIDENCIAS = [['fotografias', 'Fotografías'], ['croquis', 'Croquis'], ['informe', 'Informe de visita'], ['plano', 'Plano PN'], ['fotomontaje', 'Fotomontaje FM']];
export const puedeRegistrarEvidencia = (rol, tipo, sitio) => {
  const estado = Number(sitio.estado);
  const equipoActivo = obtenerEquipoTerrenoActivo();
  const asignado = rol === 'jefe' || (rol === 'revisor' && tipo === 'fotomontaje') || (rol === 'terreno' && sitio.equipo === equipoActivo) || (rol === 'dibujante' && sitio.dibujante === ACTORES.dibujante);
  const enEtapa = tipo === 'plano'
    ? [4, 7].includes(estado) && (estado !== 7 || sitio.observacionDestino === 'dibujante')
    : tipo === 'fotomontaje'
      ? [6, 8].includes(estado)
      : [2, 7].includes(estado) && (estado !== 7 || sitio.observacionDestino === 'terreno');
  const rolValido = tipo === 'fotomontaje' ? ['revisor', 'jefe'].includes(rol)
    : tipo === 'plano' ? ['dibujante', 'jefe'].includes(rol)
      : ['terreno', 'jefe'].includes(rol);
  return asignado && enEtapa && rolValido;
};
export const evidenciasHtml = (rol, sitio) => {
  const req = requisitosSitio(sitio);
  const requierePlano = ['TSS Nuevo', 'Survey'].includes(sitio.tipo);
  return `<div class="evidence-list">${EVIDENCIAS.map(([tipo, label]) => {
    const obligatorio = tipo === 'fotomontaje'
      ? sitio.cliente === 'WOM' && sitio.tipo === 'TSS Nuevo'
      : tipo === 'plano'
        ? requierePlano
        : ['fotografias', 'croquis', 'informe'].includes(tipo);
    const registrado = Boolean(sitio.evidencias?.[tipo] ?? (obligatorio && req[tipo]));
    if (!obligatorio && !registrado) return '';
    return `<div class="evidence-row"><span><b>${esc(label)}</b><small>${registrado ? esc(sitio.archivos?.find(a => a.tipo === tipo)?.nombre || 'Registro persistido') : 'Pendiente'}</small></span>${registrado ? '<span class="status-ok">Registrado</span>' : puedeRegistrarEvidencia(rol, tipo, sitio) ? `<button class="btn g" type="button" data-evidencia="${tipo}">Registrar</button>` : '<span class="text-sm text-muted">Pendiente de otro rol</span>'}</div>`;
  }).join('')}</div>`;
};

export const googleMapsUrl = sitio => {
  const lat = Number(sitio?.latitud);
  const lng = Number(sitio?.longitud);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return '';
  return `https://www.google.com/maps?q=${encodeURIComponent(`${lat.toFixed(5)},${lng.toFixed(5)}`)}`;
};

export const datosHtml = (rol, sitio) => {
  const rondaTexto = sitio.rondaRevision ? ` · Ronda #${sitio.rondaRevision}` : '';
  const revision = sitio.revision
    ? `${sitio.revision.resultado === 'aprobado' ? 'Aprobado' : 'Observado'} ${sitio.revision.fecha}${rondaTexto}`
    : (obtenerEstadoOperativo(sitio) ?? -1) >= 3 ? `Pendiente de revisión${rondaTexto}` : 'Aún sin informe';
  const mapsHref = googleMapsUrl(sitio);
  const ubicacionHtml = mapsHref
    ? `<p class="mt-1"><b>Ubicación GPS:</b> ${Number(sitio.latitud).toFixed(5)}, ${Number(sitio.longitud).toFixed(5)} · <a class="detail-maps-link" href="${esc(mapsHref)}" target="_blank" rel="noopener noreferrer">Abrir en Google Maps ↗</a></p>`
    : '';
  const entregaHtml = sitio.entregaNumero
    ? `<p class="mt-1"><b>Entrega registrada:</b> Entrega #${esc(sitio.entregaNumero)} · Canal: ${esc(sitio.canalEntrega === 'correo' ? 'Correo electrónico' : 'Plataforma del cliente')}</p>`
    : '';
  const rfHtml = sitio.validacionRf
    ? `<p class="mt-1"><b>Validación RF (WOM):</b> ${esc(sitio.validacionRf.factibilidad)} · ${esc(sitio.validacionRf.tecnologia)} · Azimut ${esc(sitio.validacionRf.orientacion)}${sitio.validacionRf.observacion ? ` (${esc(sitio.validacionRf.observacion)})` : ''}</p>`
    : '';
  const esFallida = esVisitaFallida(sitio);
  const facturacionHtml = rol === 'jefe'
    ? sitio.facturacion?.monto > 0
      ? `<div class="detail-highlight ${esFallida ? 'detail-highlight--warn' : 'detail-highlight--ok'} mt-2"><b>${esFallida ? 'Facturación cerrada (por visita fallida):' : 'Facturación cerrada:'}</b> ${esc(formatoCLP(sitio.facturacion.monto))} (${esc(sitio.facturacion.moneda || 'CLP')})</div>`
      : Number(sitio.montoAdjudicado) > 0 && Number(sitio.estado) !== 13
        ? `<p class="mt-1"><b>Monto adjudicado (solo Jefe):</b> ${esc(formatoCLP(sitio.montoAdjudicado))}</p>`
        : ''
    : '';
  const excepcionHtml = [
    sitio.motivoAnulacion ? `<div class="detail-highlight detail-highlight--alert mt-2"><b>Motivo de anulación:</b> ${esc(sitio.motivoAnulacion)}</div>` : '',
    sitio.motivoVisitaFallida ? `<div class="detail-highlight detail-highlight--warn mt-2"><b>Motivo de visita fallida:</b> ${esc(sitio.motivoVisitaFallida)}</div>` : '',
  ].join('');
  return `<b>Datos del sitio</b><p class="mt-2"><b>Identidad:</b> ${esc(sitio.cliente)} · ${esc(sitio.nemonico || sitio.id)} · alt. ${esc(sitio.alternativa || 'A')} · intento ${esc(sitio.intento || 1)}</p><p class="mt-1"><b>Tipo de visita:</b> ${esc(sitio.tipo)}</p><p class="mt-1"><b>Comuna / región:</b> ${esc(sitio.comuna)}</p>${ubicacionHtml}<p class="mt-1"><b>Plazo:</b> ${esc(sitio.plazo)}</p><p class="mt-1"><b>Equipo de terreno:</b> ${esc(sitio.equipo)}</p><p class="mt-1"><b>Revisión:</b> ${esc(revision)}</p><p class="mt-1"><b>Dibujante:</b> ${esc(sitio.dibujante ?? 'Sin asignar')}</p>${entregaHtml}${rfHtml}${facturacionHtml}${excepcionHtml}${sitio.observacion ? `<p class="mt-1"><b>Observación:</b> ${esc(sitio.observacion)}</p>` : ''}${checklistHtml(sitio)}<b class="mt-3" style="display:block">Evidencias y archivos</b>${evidenciasHtml(rol, sitio)}`;
};

const historialHtml = sitio => [...(sitio.historial ?? [])].reverse().map((item, i) => `<p class="${i ? 'mt-1' : 'mt-2'}">${esc(item.fecha)} · ${esc(item.texto)}${item.estado === null ? '' : ` → <b>${esc(ESTADOS[item.estado] ?? 'Estado')}</b>`}</p>`).join('');
const accionesHtml = (rol, sitio) => {
  const { etiqueta, inicio } = ROLES[rol];
  const siguiente = accionSiguiente(sitio);
  const alternativas = accionesAlternativas(rol, sitio);
  let principal;
  if (rol === 'revisor' && !siguiente?.personalizada) {
    principal = `<p class="text-sm text-muted mt-2">El fotomontaje se registra aquí o desde el detalle antes de entregar. El dictamen se ejecuta desde la bandeja.</p><div class="flex gap-2 mt-2 flex-wrap"><a class="btn" href="${urlPara('revisor.html', rol)}">Ir a Revisión</a></div>`;
  } else if (siguiente?.roles.includes(rol)) {
    const bloqueo = motivoBloqueo(rol, sitio, siguiente);
    const montoPendiente = ['facturar', 'facturar_fallida'].includes(siguiente.id) && bloqueo?.includes('monto positivo');
    const montoSugerido = Number(sitio.montoFacturar) > 0
      ? Number(sitio.montoFacturar)
      : siguiente.id === 'facturar' && Number(sitio.montoAdjudicado) > 0
        ? Number(sitio.montoAdjudicado)
        : '';
    const montoHtml = ['facturar', 'facturar_fallida'].includes(siguiente.id)
      ? `<label class="text-sm mt-2" style="display:block">${siguiente.id === 'facturar_fallida' ? 'Tarifa de visita fallida' : 'Monto a facturar'} (CLP)<input class="in" type="number" min="1" step="1" inputmode="numeric" data-monto-facturar value="${montoSugerido}" required></label>` : '';
    principal = bloqueo && !montoPendiente
      ? `<div class="flex gap-2 mt-2 flex-wrap"><button class="btn" type="button" disabled>${esc(siguiente.etiqueta)}</button></div><p class="text-sm text-muted mt-1">No disponible: ${esc(bloqueo)}</p>`
      : `${montoHtml}<div class="flex gap-2 mt-2 flex-wrap"><button class="btn" type="button" data-accion="${esc(siguiente.id)}">${esc(siguiente.etiqueta)}</button></div><p class="text-sm text-muted mt-1">${esc(ESTADOS[siguiente.desde] ?? 'Etapa personalizada')} → ${esc(ESTADOS[siguiente.hacia] ?? 'Siguiente etapa')}</p>`;
  } else {
    principal = `<p class="text-sm text-muted mt-2">Sin acciones para tu rol en «${esc(ESTADOS[sitio.estado] ?? 'Estado personalizado')}».</p>`;
  }
  const excepcionesHtml = alternativas.length ? `<div class="mt-3"><b>Acciones excepcionales${rol === 'jefe' ? ' del Jefe' : ''}</b><div class="flex gap-2 mt-2 flex-wrap">${alternativas.map(accion => `<button class="btn g" type="button" data-accion="${esc(accion.id)}">${esc(accion.etiqueta)}</button>`).join('')}</div><small class="text-sm text-muted">Se solicitará un motivo y confirmación antes de registrar una excepción.</small></div>` : '';
  const puedeRevertir = puedeRevertirVisitaFallida(rol, sitio);
  const minutosRestantes = puedeRevertir ? Math.max(1, Math.ceil(tiempoRestanteReversionFallida(sitio) / 60000)) : 0;
  const reversionHtml = puedeRevertir
    ? `<div class="reversion-window-notice mt-3"><b>Ventana hábil de reversión (1 hora)</b><span>Quedan <strong>${minutosRestantes} min</strong> para cancelar esta visita fallida y retomar el trabajo si cambiaron las condiciones en terreno.</span><div class="mt-2"><button class="btn g" type="button" data-revertir-fallida>Revertir visita fallida</button></div></div>`
    : '';
  return `<b class="mt-3" style="display:block">Acciones disponibles para tu rol (${esc(etiqueta)})</b>${principal}${reversionHtml}${excepcionesHtml}<div class="flex gap-2 mt-2 flex-wrap"><button class="btn g" type="button" data-drive>Ver archivos registrados</button><a class="btn g" href="${urlPara(inicio, rol)}">${rol === 'jefe' ? 'Volver al panel' : 'Volver a mi inicio'}</a></div>`;
};

export function initDetalleFlow(rol) {
  const params = new URLSearchParams(location.search);
  let activeId = params.get('sitio') ?? sitioPorDefecto(rol);
  const { etiqueta, inicio } = ROLES[rol];
  const inicial = activeId ? obtenerSitio(activeId) : null;
  if (!inicial) { mostrarAccesoDenegado(etiqueta, 'No hay un sitio disponible para mostrar con tu rol.', urlPara(inicio, rol), 'Ir a mi inicio'); return; }
  if (!esPropio(rol, inicial)) { mostrarAccesoDenegado(etiqueta, `El sitio ${inicial.id} no es de tu alcance.`, urlPara(inicio, rol), 'Volver a mi inicio'); return; }

  let filtroSelector = '';

  const pintarSelector = () => {
    const contenedor = document.getElementById('detalle-selector');
    if (!contenedor) return;
    const accesibles = listarSitios().filter(s => esPropio(rol, s));
    contenedor.innerHTML = selectorSitiosHtml(accesibles, activeId, rol);
    const searchEl = contenedor.querySelector('[data-site-picker-search]');
    const aplicarFiltroSelector = () => {
      const q = filtroSelector.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      contenedor.querySelectorAll('[data-pick-site]').forEach(btn => {
        const s = accesibles.find(item => item.id === btn.dataset.pickSite);
        const texto = `${s?.id ?? ''} ${s?.nombre ?? ''} ${s?.cliente ?? ''} ${s?.tipo ?? ''} ${s?.comuna ?? ''}`
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        btn.style.display = !q || q.split(/\s+/).every(t => texto.includes(t)) ? '' : 'none';
      });
    };
    if (searchEl) {
      searchEl.value = filtroSelector;
      searchEl.addEventListener('input', () => {
        filtroSelector = searchEl.value;
        aplicarFiltroSelector();
      });
      aplicarFiltroSelector();
    }
    contenedor.querySelectorAll('[data-pick-site]').forEach(btn => btn.addEventListener('click', () => {
      const nuevoId = btn.dataset.pickSite;
      if (!nuevoId || nuevoId === activeId) return;
      activeId = nuevoId;
      try { history.replaceState(null, '', urlPara('detalle.html', rol, { sitio: activeId })); } catch { /* ignore */ }
      pintar();
    }));
  };

  const pintar = () => {
    const sitio = obtenerSitio(activeId);
    if (!sitio) return;
    pintarSelector();
    actualizarNotificaciones(rol);
    const estadoActual = listarEstados().find(estado => estado.index === Number(sitio.estado));
    document.title = `Detalle del sitio ${sitio.id} · EGC Ingeniería`;
    document.querySelector('.top h1').textContent = `Sitio ${sitio.id} · ${sitio.nombre}`;
    document.getElementById('detalle-estado').innerHTML = chip(sitio.estado, { atraso: sitio.atraso, visitaFallida: esVisitaFallida(sitio) });
    const progreso = document.getElementById('detalle-pasos');
    progreso.setAttribute('aria-label', `Progreso del sitio: etapa ${String(estadoActual?.posicion ?? 1).padStart(2, '0')} de ${listarEstados().length}, ${estadoActual?.nombre ?? 'Estado desconocido'}.`);
    progreso.innerHTML = pasosHtml(sitio);
    const pasoActual = progreso.querySelector('[aria-current="step"]');
    if (pasoActual) requestAnimationFrame(() => { const left = progreso.scrollLeft + pasoActual.getBoundingClientRect().left - progreso.getBoundingClientRect().left; progreso.scrollLeft = Math.max(0, Math.min(left - (progreso.clientWidth - pasoActual.clientWidth) / 2, progreso.scrollWidth - progreso.clientWidth)); });
    document.getElementById('detalle-datos').innerHTML = datosHtml(rol, sitio);
    document.getElementById('detalle-historial').innerHTML = `<b>Historial</b>${historialHtml(sitio)}${accionesHtml(rol, sitio)}`;

    document.querySelectorAll('[data-evidencia]').forEach(button => button.addEventListener('click', async () => {
      const tipo = button.dataset.evidencia;
      const etiquetaTipo = EVIDENCIAS.find(([clave]) => clave === tipo)?.[1] ?? tipo;
      const carga = await abrirModalEvidencia({ tipo, etiquetaTipo, sitio });
      if (!carga) return;
      const result = registrarEvidencia(sitio.id, tipo, carga.nombre, rol, { url: carga.url, nota: carga.nota });
      if (!result.ok) return avisoRechazo(result.error, etiqueta);
      Object.assign(sitio, result.sitio); pintar();
      mostrarAviso({ titulo: 'Evidencia registrada', texto: `<b>${esc(carga.nombre)}</b> quedó vinculado al expediente.`, detalle: 'El avance de estado se habilita cuando se cumplen los requisitos.' });
    }));
    document.querySelectorAll('[data-accion]').forEach(button => button.addEventListener('click', async event => {
      const accion = event.currentTarget.dataset.accion;
      const esAnulacion = ['anular', 'anular_programado'].includes(accion);
      const esFallida = ['visita_fallida', 'visita_fallida_visitado'].includes(accion);
      const monto = document.querySelector('[data-monto-facturar]')?.value;
      let detalles = {};
      if (esAnulacion || esFallida) {
        const motivo = await abrirModalMotivo({
          titulo: esAnulacion ? 'Anular asignación de sitio' : 'Registrar visita fallida',
          subtitulo: `Sitio ${sitio.id} · ${sitio.nombre} (${sitio.cliente})`,
          etiqueta: esAnulacion ? 'Motivo de anulación' : 'Motivo de la visita fallida',
          placeholder: esAnulacion ? 'Ej.: Sitio cancelado por el cliente antes de la visita…' : 'Ej.: Acceso cerrado o permiso pendiente en terreno…',
          textoConfirmar: 'Continuar',
        });
        if (!motivo) return;
        const confirmado = await abrirModalConfirmacion({
          titulo: esAnulacion ? 'Confirmar anulación definitiva' : 'Confirmar visita fallida',
          mensaje: esAnulacion
            ? `¿Confirmas anular el sitio ${sitio.id} · ${sitio.nombre}?`
            : `¿Confirmas marcar el sitio ${sitio.id} · ${sitio.nombre} como «Visita fallida»?`,
          detalle: esAnulacion
            ? `Motivo: «${motivo}». El estado Anulado es final y bloquea la facturación.`
            : `Motivo: «${motivo}». El Jefe verá el cambio de inmediato; Terreno tendrá 60 minutos hábiles para revertirlo si cambian las condiciones.`,
          textoConfirmar: esAnulacion ? 'Confirmar anulación' : 'Confirmar visita fallida',
          textoCancelar: 'Volver atrás',
          variante: 'peligro',
        });
        if (!confirmado) return;
        detalles = { motivo };
      } else if (accion === 'visita' && sitio.cliente === 'WOM') {
        const validacionRf = await abrirModalValidacionRf({ sitio });
        if (!validacionRf) return;
        detalles = { validacionRf };
      } else if (['facturar', 'facturar_fallida'].includes(accion)) {
        detalles = { montoFacturar: monto };
      }
      const result = aplicarAccion(sitio.id, accion, rol, detalles);
      if (!result.ok) return avisoRechazo(result.error, etiqueta);
      Object.assign(sitio, result.sitio); pintar(); avisoTransicion(result, etiqueta, result.remote);
    }));
    document.querySelector('[data-revertir-fallida]')?.addEventListener('click', async () => {
      const minutos = Math.max(1, Math.ceil(tiempoRestanteReversionFallida(sitio) / 60000));
      const confirmado = await abrirModalConfirmacion({
        titulo: 'Revertir visita fallida',
        mensaje: `¿Cancelar la visita fallida del sitio ${sitio.id} · ${sitio.nombre} y retomar el flujo de visita?`,
        detalle: `Plazo hábil vigente (${minutos} min restantes). El movimiento quedará auditado en el historial del sitio.`,
        textoConfirmar: 'Sí, revertir visita fallida',
        textoCancelar: 'Mantener como fallida',
        variante: 'primario',
      });
      if (!confirmado) return;
      const result = revertirVisitaFallida(sitio.id, rol, { motivo: 'Condiciones favorables retomadas en terreno' });
      if (!result.ok) return avisoRechazo(result.error, etiqueta);
      Object.assign(sitio, result.sitio); pintar(); avisoTransicion(result, etiqueta, false);
    });
    document.querySelector('[data-drive]')?.addEventListener('click', () => { void abrirModalArchivos({ sitio }); });
  };
  pintar();
}
