// Vistas móviles de Terreno y Dibujante: tarjetas por sitio propio con la acción que su rol puede ejecutar.
import {
  ESTADOS, ACTORES, listarSitios, obtenerSitio, obtenerEstado, accionSiguiente, motivoBloqueo, aplicarAccion,
  registrarEvidencia, obtenerEquipoTerrenoActivo, fijarEquipoTerrenoActivo,
} from './store.js';
import { ROLES, urlPara } from './roles.js';
import { esc, chip, checklistHtml, avisoTransicion, avisoRechazo, mostrarAviso } from './ui.js';
import { abrirModalEvidencia, abrirModalMotivo, abrirModalValidacionRf } from './modal.js';

const EVIDENCIAS_TERRENO = [['fotografias', 'Fotografías'], ['croquis', 'Croquis'], ['informe', 'Informe de visita']];
const metaHtml = s => `${esc(s.cliente)} · ${esc(s.tipo)} · Plazo ${s.plazo.slice(0, 5)}`;

const ubicacionTerrenoHtml = s => {
  const lat = Number(s.latitud);
  const lng = Number(s.longitud);
  const tieneGps = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
  const mapsUrl = tieneGps ? `https://www.google.com/maps?q=${encodeURIComponent(`${lat.toFixed(5)},${lng.toFixed(5)}`)}` : '';
  return `<div class="field-location-meta">
    <span><b>Comuna:</b> ${esc(s.comuna || 'Sin comuna')}</span>
    ${tieneGps ? `<span><b>GPS:</b> ${lat.toFixed(4)}, ${lng.toFixed(4)}</span><a class="detail-maps-link" href="${esc(mapsUrl)}" target="_blank" rel="noopener noreferrer">Cómo llegar (Maps) ↗</a>` : ''}
  </div>`;
};

const evidenciasRapidasHtml = (s, rol) => {
  if (rol !== 'terreno') return '';
  const estado = Number(s.estado);
  const puedeCargar = estado === 2 || (estado === 7 && s.observacionDestino === 'terreno');
  if (!puedeCargar) return '';
  const pendientes = EVIDENCIAS_TERRENO.filter(([tipo]) => !s.evidencias?.[tipo]);
  if (!pendientes.length) return '';
  return `<div class="quick-evidence-bar">
    <span class="quick-evidence-label">Carga rápida de evidencias:</span>
    <div class="quick-evidence-actions">${pendientes.map(([tipo, label]) => `<button class="btn g quick-evidence-btn" type="button" data-quick-evidence="${tipo}">+ ${esc(label)}</button>`).join('')}</div>
  </div>`;
};

function tarjeta(s, rol) {
  const siguiente = accionSiguiente(s);
  const autorizado = Boolean(siguiente?.roles.includes(rol));
  const bloqueo = autorizado ? motivoBloqueo(rol, s, siguiente) : null;
  const puede = autorizado && !bloqueo;
  const nota = s.observacion
    ? `<p class="text-sm text-muted mt-1">Observación del revisor: ${esc(s.observacion)}</p>`
    : '';
  const sinAccion = bloqueo
    ? `<p class="flow-blocked text-sm mt-1"><b>Avance bloqueado:</b> ${esc(bloqueo)}</p>`
    : puede ? '' : `<p class="text-sm text-muted mt-1">${
    s.estado === 5 ? 'Plano enlazado. El jefe de área lo enviará a revisión.' : `Sin acciones pendientes para tu rol en «${ESTADOS[s.estado] ?? 'estado personalizado'}».`}</p>`;
  const visitaFallidaId = s.estado === 1 ? 'visita_fallida' : 'visita_fallida_visitado';
  const visitaFallida = rol === 'terreno' && [1, 2].includes(s.estado)
    ? `<button class="btn g" type="button" data-accion="${visitaFallidaId}">Registrar visita fallida</button>` : '';
  const acciones = `<div class="card-actions">${puede ? `<button class="btn" type="button" data-accion="${siguiente.id}">${esc(siguiente.etiqueta)}</button>` : bloqueo ? `<button class="btn" type="button" disabled>${esc(siguiente.etiqueta)}</button>` : ''}${visitaFallida}<a class="btn g" href="${urlPara('detalle.html', rol, { sitio: s.id })}">Ver detalle</a></div>`;
  return `
      <article class="card" data-sitio="${esc(s.id)}">
        <div class="card-heading"><b>${esc(s.id)} · ${esc(s.nombre)}</b>${chip(s.estado, { atraso: s.atraso })}</div>
        <p class="text-sm text-muted mt-1">${metaHtml(s)}</p>
        ${rol === 'terreno' ? ubicacionTerrenoHtml(s) : ''}
        ${checklistHtml(s, rol === 'terreno' ? 'Evidencias para entregar a revisión' : 'Requisitos de producción')}
        ${evidenciasRapidasHtml(s, rol)}
        ${nota}${sinAccion}
        ${acciones}
      </article>`;
}

function iniciar(rol, filtro, vacio) {
  const lista = document.querySelector('[data-lista]');
  if (!lista) return () => {};

  const pintar = idDestacado => {
    const sitios = listarSitios().filter(filtro);
    lista.innerHTML = sitios.length ? sitios.map(s => tarjeta(s, rol)).join('') : `<div class="card"><p class="text-sm text-muted">${typeof vacio === 'function' ? vacio() : vacio}</p></div>`;
    if (idDestacado) lista.querySelector(`[data-sitio="${CSS.escape(idDestacado)}"] .chip`)?.classList.add('chip-nuevo');
  };

  lista.addEventListener('click', async e => {
    const quickBtn = e.target.closest('[data-quick-evidence]');
    if (quickBtn) {
      const id = quickBtn.closest('[data-sitio]').dataset.sitio;
      const sitio = obtenerSitio(id);
      if (!sitio) return;
      const tipo = quickBtn.dataset.quickEvidence;
      const etiquetaTipo = EVIDENCIAS_TERRENO.find(([clave]) => clave === tipo)?.[1] ?? tipo;
      const carga = await abrirModalEvidencia({ tipo, etiquetaTipo, sitio });
      if (!carga) return;
      const res = registrarEvidencia(id, tipo, carga.nombre, rol, { url: carga.url, nota: carga.nota });
      if (!res.ok) { avisoRechazo(res.error, ROLES[rol].etiqueta); return; }
      pintar(id);
      mostrarAviso({ titulo: 'Evidencia registrada', texto: `<b>${esc(carga.nombre)}</b> quedó vinculada al sitio ${esc(id)}.`, detalle: 'Cuando completes las 3 evidencias se habilita «Completar evidencias».' });
      return;
    }

    const boton = e.target.closest('[data-accion]');
    if (!boton) return;
    const id = boton.closest('[data-sitio]').dataset.sitio;
    const sitio = obtenerSitio(id);
    const accionId = boton.dataset.accion;
    let datos = {};
    if (accionId.startsWith('visita_fallida')) {
      const motivo = await abrirModalMotivo({
        titulo: 'Registrar visita fallida',
        subtitulo: sitio ? `Sitio ${sitio.id} · ${sitio.nombre} (${sitio.comuna})` : '',
        etiqueta: 'Motivo de la visita fallida',
        placeholder: 'Ej.: Acceso cerrado, cliente no disponible o condición climática adversa…',
        textoConfirmar: 'Registrar visita fallida',
      });
      if (!motivo) return;
      datos = { motivo };
    } else if (accionId === 'visita' && sitio?.cliente === 'WOM') {
      const validacionRf = await abrirModalValidacionRf({ sitio });
      if (!validacionRf) return;
      datos = { validacionRf };
    }
    const r = aplicarAccion(id, accionId, rol, datos);
    if (!r.ok) { avisoRechazo(r.error, ROLES[rol].etiqueta); return; }
    pintar(id);
    avisoTransicion(r, ROLES[rol].etiqueta);
  });
  pintar();
  return pintar;
}

const estadoPersonalizadoAsignado = (sitio, rol) => Boolean(obtenerEstado(Number(sitio.estado))?.personalizado && accionSiguiente(sitio)?.roles.includes(rol));

export function initTerrenoFlow(rol) {
  const actualizarCabeceraEquipo = equipo => {
    const heading = document.querySelector('[data-terreno-heading]');
    if (heading) heading.textContent = `Visitas asignadas a ${equipo}`;
    const emailEl = document.querySelector('.top .user-email');
    if (emailEl) emailEl.textContent = equipo === 'Equipo B' ? 'terreno.b@empresa.cl' : 'terreno.a@empresa.cl';
    document.querySelectorAll('[data-select-team]').forEach(btn => {
      const activo = btn.dataset.selectTeam === equipo;
      btn.setAttribute('aria-pressed', String(activo));
      btn.classList.toggle('is-active', activo);
    });
  };

  const pintar = iniciar(
    rol,
    s => s.equipo === obtenerEquipoTerrenoActivo() && (((s.estado >= 1 && s.estado <= 3) || (s.estado === 7 && s.observacionDestino === 'terreno')) || estadoPersonalizadoAsignado(s, rol)),
    () => `No hay visitas pendientes asignadas a ${obtenerEquipoTerrenoActivo()} en este momento.`,
  );

  actualizarCabeceraEquipo(obtenerEquipoTerrenoActivo());
  document.querySelectorAll('[data-select-team]').forEach(btn => {
    btn.addEventListener('click', () => {
      const equipo = fijarEquipoTerrenoActivo(btn.dataset.selectTeam);
      actualizarCabeceraEquipo(equipo);
      pintar();
    });
  });
}

export const initDibujanteFlow = rol => iniciar(
  rol,
  s => s.dibujante === ACTORES.dibujante && (((s.estado >= 4 && s.estado <= 5) || (s.estado === 7 && s.observacionDestino === 'dibujante')) || estadoPersonalizadoAsignado(s, rol)),
  'No tienes planos asignados por ahora.'
);
