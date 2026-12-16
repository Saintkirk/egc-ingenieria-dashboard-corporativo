// Vistas móviles de Terreno y Dibujante: tarjetas por sitio propio con la acción que su rol puede ejecutar.
import {
  ESTADOS, esPropio, listarSitios, obtenerSitio, obtenerEstado, accionSiguiente, motivoBloqueo, aplicarAccion,
  registrarEvidencia, obtenerEquipoTerrenoActivo, fijarEquipoTerrenoActivo,
  puedeRevertirVisitaFallida, revertirVisitaFallida, tiempoRestanteReversionFallida,
} from './store.js';
import { ROLES, urlPara, iniciarSesionDemo } from './roles.js';
import { resolverUsuario } from '../../shared/demo-users.ts';
import { todayIso } from '../../shared/workflow.ts';
import { esc, chip, checklistHtml, avisoTransicion, avisoRechazo, mostrarAviso } from './ui.js';
import { abrirModalConfirmacion, abrirModalEvidencia, abrirModalMotivo, abrirModalValidacionRf } from './modal.js';
import { actualizarNotificaciones } from './notifications.js';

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

function tarjeta(s, rol, actor = rol) {
  const siguiente = accionSiguiente(s);
  const autorizado = Boolean(siguiente?.roles.includes(rol));
  const bloqueo = autorizado ? motivoBloqueo(actor, s, siguiente) : null;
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
  const puedeRevertir = rol === 'terreno' && puedeRevertirVisitaFallida(actor, s);
  const minutosRestantes = puedeRevertir ? Math.max(1, Math.ceil(tiempoRestanteReversionFallida(s) / 60000)) : 0;
  const avisoReversion = puedeRevertir
    ? `<div class="reversion-window-notice"><b>Visita fallida notificada al Jefe · Ventana hábil activa</b><span>Quedan <strong>${minutosRestantes} min</strong> para cancelar esta visita fallida y retomar el sitio si cambiaron las condiciones en terreno.</span></div>`
    : '';
  const botonRevertir = puedeRevertir
    ? '<button class="btn g" type="button" data-revertir-fallida>Revertir visita fallida</button>'
    : '';
  // La fecha real de la visita define el plazo (visita + 7 días); por defecto, hoy.
  const fechaVisita = puede && siguiente.id === 'visita'
    ? `<label class="text-sm mt-2" style="display:block">Fecha de la visita<input class="in" type="date" data-fecha-visita value="${todayIso()}" max="${todayIso()}" required></label>`
    : '';
  const correccion = rol === 'dibujante' && Number(s.estado) === 7 && s.observacionDestino === 'dibujante'
    ? '<button class="btn" type="button" data-accion="subir_correccion">Subir corrección PN</button>'
    : '';
  const acciones = `${fechaVisita}<div class="card-actions">${correccion}${puede ? `<button class="btn" type="button" data-accion="${siguiente.id}">${esc(siguiente.etiqueta)}</button>` : bloqueo ? `<button class="btn" type="button" disabled>${esc(siguiente.etiqueta)}</button>` : ''}${visitaFallida}${botonRevertir}<a class="btn g" href="${urlPara('detalle.html', rol, { sitio: s.id })}">Ver detalle</a></div>`;
  return `
      <article class="card" data-sitio="${esc(s.id)}">
        <div class="card-heading"><b>${esc(s.id)} · ${esc(s.nombre)}</b>${chip(s.estado, { atraso: s.atraso })}</div>
        <p class="text-sm text-muted mt-1">${metaHtml(s)}</p>
        ${rol === 'terreno' ? ubicacionTerrenoHtml(s) : ''}
        ${checklistHtml(s, rol === 'terreno' ? 'Evidencias para entregar a revisión' : 'Requisitos de producción')}
        ${evidenciasRapidasHtml(s, rol)}
        ${avisoReversion}${nota}${sinAccion}
        ${acciones}
      </article>`;
}

function iniciar(rol, obtenerActor, filtro, vacio) {
  const lista = document.querySelector('[data-lista]');
  if (!lista) return () => {};

  const actualizarTitulo = () => {
    const usuario = resolverUsuario(obtenerActor());
    const titulo = document.getElementById(rol === 'terreno' ? 'terreno-title' : 'dibujante-title');
    if (titulo && usuario) titulo.textContent = `${rol === 'terreno' ? 'Visitas asignadas a' : 'Sitios asignados a'} ${usuario.nombre}`;
  };
  actualizarTitulo();

  const pintar = idDestacado => {
    const actor = obtenerActor();
    actualizarTitulo();
    const sitios = listarSitios().filter(s => filtro(s, actor));
    lista.innerHTML = sitios.length
      ? sitios.map(s => tarjeta(s, rol, actor)).join('')
      : `<div class="card"><p class="text-sm text-muted">${typeof vacio === 'function' ? vacio(actor) : vacio}</p></div>`;
    if (idDestacado) lista.querySelector(`[data-sitio="${CSS.escape(idDestacado)}"] .chip`)?.classList.add('chip-nuevo');
    actualizarNotificaciones(rol, document, resolverUsuario(actor));
  };

  lista.addEventListener('click', async e => {
    const actor = obtenerActor();
    const quickBtn = e.target.closest('[data-quick-evidence]');
    if (quickBtn) {
      const id = quickBtn.closest('[data-sitio]').dataset.sitio;
      const sitio = obtenerSitio(id);
      if (!sitio) return;
      const tipo = quickBtn.dataset.quickEvidence;
      const etiquetaTipo = EVIDENCIAS_TERRENO.find(([clave]) => clave === tipo)?.[1] ?? tipo;
      const carga = await abrirModalEvidencia({ tipo, etiquetaTipo, sitio });
      if (!carga) return;
      const res = registrarEvidencia(id, tipo, carga.nombre, actor, { url: carga.url, nota: carga.nota });
      if (!res.ok) { avisoRechazo(res.error, ROLES[rol].etiqueta); return; }
      pintar(id);
      mostrarAviso({ titulo: 'Evidencia registrada', texto: `<b>${esc(carga.nombre)}</b> quedó vinculada al sitio ${esc(id)}.`, detalle: 'Cuando completes las 3 evidencias se habilita «Completar evidencias».' });
      return;
    }

    const revertBtn = e.target.closest('[data-revertir-fallida]');
    if (revertBtn) {
      const id = revertBtn.closest('[data-sitio]').dataset.sitio;
      const sitio = obtenerSitio(id);
      if (!sitio) return;
      const minutos = Math.max(1, Math.ceil(tiempoRestanteReversionFallida(sitio) / 60000));
      const confirmado = await abrirModalConfirmacion({
        titulo: 'Revertir visita fallida',
        mensaje: `¿Cancelar la visita fallida del sitio ${sitio.id} · ${sitio.nombre} y volver a dejarlo habilitado para visitar?`,
        detalle: `Aún estás dentro del plazo hábil (${minutos} min restantes). El cambio quedará registrado en el historial para el Jefe de área.`,
        textoConfirmar: 'Sí, revertir visita fallida',
        textoCancelar: 'Mantener como fallida',
        variante: 'primario',
      });
      if (!confirmado) return;
      const res = revertirVisitaFallida(id, actor, { motivo: 'Condiciones favorables retomadas en terreno' });
      if (!res.ok) { avisoRechazo(res.error, ROLES[rol].etiqueta); return; }
      pintar(id);
      avisoTransicion(res, ROLES[rol].etiqueta);
      return;
    }

    const boton = e.target.closest('[data-accion]');
    if (!boton) return;
    const tarjetaSitio = boton.closest('[data-sitio]');
    const id = tarjetaSitio.dataset.sitio;
    const sitio = obtenerSitio(id);
    const accionId = boton.dataset.accion;
    if (accionId === 'subir_correccion') {
      const carga = await abrirModalEvidencia({ tipo: 'plano', etiquetaTipo: 'Plano PN corregido', sitio });
      if (!carga) return;
      const registro = registrarEvidencia(id, 'plano', carga.nombre, actor, { url: carga.url, nota: carga.nota });
      if (!registro.ok) { avisoRechazo(registro.error, ROLES[rol].etiqueta); return; }
      pintar(id);
      mostrarAviso({ titulo: 'Corrección cargada', texto: `<b>${esc(carga.nombre)}</b> quedó registrada como nueva versión del PN.`, detalle: 'Ahora puedes cerrar la corrección para volver a En revisión.' });
      return;
    }
    let datos = {};
    if (accionId.startsWith('visita_fallida')) {
      const motivo = await abrirModalMotivo({
        titulo: 'Registrar visita fallida',
        subtitulo: sitio ? `Sitio ${sitio.id} · ${sitio.nombre} (${sitio.comuna})` : '',
        etiqueta: 'Motivo de la visita fallida',
        placeholder: 'Ej.: Acceso cerrado, cliente no disponible o condición climática adversa…',
        textoConfirmar: 'Continuar',
      });
      if (!motivo) return;
      const confirmado = await abrirModalConfirmacion({
        titulo: 'Confirmar visita fallida',
        mensaje: `¿Confirmas marcar el sitio ${sitio?.id ?? id} · ${sitio?.nombre ?? ''} como «Visita fallida»?`,
        detalle: `Motivo: «${motivo}». Se avisará de inmediato al Jefe de área; tendrás 60 minutos hábiles para revertir este estado si cambian las condiciones en terreno.`,
        textoConfirmar: 'Confirmar visita fallida',
        textoCancelar: 'Volver atrás',
        variante: 'peligro',
      });
      if (!confirmado) return;
      datos = { motivo };
    } else if (accionId === 'visita') {
      const fechaVisita = tarjetaSitio.querySelector('[data-fecha-visita]')?.value;
      if (sitio?.cliente === 'WOM') {
        const validacionRf = await abrirModalValidacionRf({ sitio });
        if (!validacionRf) return;
        datos = { fechaVisita, validacionRf };
      } else {
        datos = { fechaVisita };
      }
    } else if (accionId === 'plano') {
      const carga = await abrirModalEvidencia({ tipo: 'plano', etiquetaTipo: 'Plano PN', sitio });
      if (!carga) return;
      const registro = registrarEvidencia(id, 'plano', carga.nombre, actor, { url: carga.url, nota: carga.nota });
      if (!registro.ok) { avisoRechazo(registro.error, ROLES[rol].etiqueta); return; }
    }
    const r = aplicarAccion(id, accionId, actor, datos);
    if (!r.ok) { avisoRechazo(r.error, ROLES[rol].etiqueta); return; }
    pintar(id);
    avisoTransicion(r, ROLES[rol].etiqueta);
  });
  pintar();
  return pintar;
}

const estadoPersonalizadoAsignado = (sitio, rol) => Boolean(obtenerEstado(Number(sitio.estado))?.personalizado && accionSiguiente(sitio)?.roles.includes(rol));

export function initTerrenoFlow(rol, usuario = null) {
  if (usuario?.equipo) fijarEquipoTerrenoActivo(usuario.equipo);
  let actorActual = usuario ?? resolverUsuario(obtenerEquipoTerrenoActivo() === 'Equipo B' ? 'terreno-b' : 'terreno-a') ?? rol;

  const actualizarCabeceraEquipo = equipo => {
    const heading = document.querySelector('[data-terreno-heading]');
    if (heading) heading.textContent = `Visitas asignadas a ${equipo}`;
    const emailEl = document.querySelector('.top .user-email');
    if (emailEl) emailEl.textContent = equipo === 'Equipo B' ? 'terreno.b@empresa.cl' : 'terreno.a@empresa.cl';
    const sideRole = document.querySelector('.side-role-info strong');
    if (sideRole) sideRole.textContent = `Terreno · ${equipo}`;
    const totalEquipo = listarSitios().filter(s => s.equipo === equipo).length;
    const allLink = document.querySelector('[data-all-sites-link]');
    if (allLink) {
      allLink.href = urlPara('detalle.html', rol);
      allLink.textContent = `Ver todos los sitios de ${equipo} (${totalEquipo})`;
    }
    document.querySelectorAll('[data-select-team]').forEach(btn => {
      const activo = btn.dataset.selectTeam === equipo;
      btn.setAttribute('aria-pressed', String(activo));
      btn.classList.toggle('is-active', activo);
    });
  };

  const pintar = iniciar(
    rol,
    () => actorActual,
    (s, actor) => esPropio(actor, s) && (((s.estado >= 1 && s.estado <= 3) || (s.estado === 7 && s.observacionDestino === 'terreno') || puedeRevertirVisitaFallida(actor, s)) || estadoPersonalizadoAsignado(s, rol)),
    actor => {
      const u = resolverUsuario(actor);
      const equipo = u?.equipo || obtenerEquipoTerrenoActivo();
      const totalEquipo = listarSitios().filter(s => s.equipo === equipo).length;
      const extra = totalEquipo
        ? ` <a class="detail-maps-link" href="${esc(urlPara('detalle.html', rol))}">Ver los ${totalEquipo} ${totalEquipo === 1 ? 'sitio' : 'sitios'} de ${esc(equipo)} en Mis sitios →</a>`
        : '';
      return `No hay visitas pendientes asignadas a ${esc(equipo)} en este momento.${extra}`;
    },
  );

  actualizarCabeceraEquipo(resolverUsuario(actorActual)?.equipo || obtenerEquipoTerrenoActivo());
  document.querySelectorAll('[data-select-team]').forEach(btn => {
    btn.addEventListener('click', () => {
      const equipo = fijarEquipoTerrenoActivo(btn.dataset.selectTeam);
      const userId = equipo === 'Equipo B' ? 'terreno-b' : 'terreno-a';
      iniciarSesionDemo(userId);
      actorActual = resolverUsuario(userId) ?? rol;
      actualizarCabeceraEquipo(equipo);
      pintar();
    });
  });
}

export function initDibujanteFlow(rol, usuario = null) {
  const actor = usuario ?? rol;
  const totalAsignados = listarSitios().filter(s => esPropio(actor, s)).length;
  const allLink = document.querySelector('[data-all-sites-link]');
  if (allLink) {
    allLink.href = urlPara('detalle.html', rol);
    allLink.textContent = `Ver todos mis sitios (${totalAsignados})`;
  }
  return iniciar(
    rol,
    () => actor,
    (s, act) => esPropio(act, s) && (((s.estado >= 4 && s.estado <= 5) || (s.estado === 7 && s.observacionDestino === 'dibujante')) || estadoPersonalizadoAsignado(s, rol)),
    'No tienes planos asignados por ahora.',
  );
}
