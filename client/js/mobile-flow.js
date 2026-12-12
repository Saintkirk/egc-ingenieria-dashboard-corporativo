// Vistas móviles de Terreno y Dibujante: tarjetas por sitio propio con la acción que su rol puede ejecutar.
import { ESTADOS, esPropio, listarSitios, obtenerEstado, accionSiguiente, motivoBloqueo, aplicarAccion } from './store.js';
import { ROLES, urlPara } from './roles.js';
import { resolverUsuario } from '../../shared/demo-users.ts';
import { todayIso } from '../../shared/workflow.ts';
import { esc, chip, checklistHtml, avisoTransicion, avisoRechazo } from './ui.js';

const metaHtml = s => `${esc(s.cliente)} · ${esc(s.tipo)} · Plazo ${s.plazo.slice(0, 5)}`;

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
    s.estado === 5 ? 'Plano enlazado. El jefe de área registra la entrega.' : `Sin acciones pendientes para tu rol en «${ESTADOS[s.estado] ?? 'estado personalizado'}».`}</p>`;
  const visitaFallidaId = s.estado === 1 ? 'visita_fallida' : 'visita_fallida_visitado';
  const visitaFallida = rol === 'terreno' && [1, 2].includes(s.estado)
    ? `<button class="btn g" type="button" data-accion="${visitaFallidaId}">Registrar visita fallida</button>` : '';
  // La fecha real de la visita define el plazo (visita + 7 días); por defecto, hoy.
  const fechaVisita = puede && siguiente.id === 'visita' ? `<label class="text-sm mt-2" style="display:block">Fecha de la visita<input class="in" type="date" data-fecha-visita value="${todayIso()}" max="${todayIso()}" required></label>` : '';
  const acciones = `${fechaVisita}<div class="card-actions">${puede ? `<button class="btn" type="button" data-accion="${siguiente.id}">${esc(siguiente.etiqueta)}</button>` : bloqueo ? `<button class="btn" type="button" disabled>${esc(siguiente.etiqueta)}</button>` : ''}${visitaFallida}<a class="btn g" href="${urlPara('detalle.html', rol, { sitio: s.id })}">Ver detalle</a></div>`;
  return `
      <article class="card" data-sitio="${esc(s.id)}">
        <div class="card-heading"><b>${esc(s.id)} · ${esc(s.nombre)}</b>${chip(s.estado, { atraso: s.atraso })}</div>
        <p class="text-sm text-muted mt-1">${metaHtml(s)}</p>
        ${checklistHtml(s, rol === 'terreno' ? 'Evidencias para entregar a revisión' : 'Requisitos de producción')}
        ${nota}${sinAccion}
        ${acciones}
      </article>`;
}

function iniciar(rol, actor, filtro, vacio) {
  const lista = document.querySelector('[data-lista]');
  if (!lista) return;
  // El título nombra al equipo o dibujante de la sesión, no a una identidad fija.
  const usuario = resolverUsuario(actor);
  const titulo = document.getElementById(rol === 'terreno' ? 'terreno-title' : 'dibujante-title');
  if (titulo && usuario) titulo.textContent = `${rol === 'terreno' ? 'Visitas asignadas a' : 'Sitios asignados a'} ${usuario.nombre}`;

  const pintar = idDestacado => {
    const sitios = listarSitios().filter(filtro);
    lista.innerHTML = sitios.length ? sitios.map(s => tarjeta(s, rol, actor)).join('') : `<div class="card"><p class="text-sm text-muted">${vacio}</p></div>`;
    if (idDestacado) lista.querySelector(`[data-sitio="${CSS.escape(idDestacado)}"] .chip`)?.classList.add('chip-nuevo');
  };

  lista.addEventListener('click', e => {
    const boton = e.target.closest('[data-accion]');
    if (!boton) return;
    const id = boton.closest('[data-sitio]').dataset.sitio;
    const tarjetaSitio = boton.closest('[data-sitio]');
    const datos = boton.dataset.accion === 'visita' ? { fechaVisita: tarjetaSitio.querySelector('[data-fecha-visita]')?.value }
      : boton.dataset.accion.startsWith('visita_fallida') ? { motivo: window.prompt('Indica el motivo de la visita fallida:')?.trim() } : {};
    const r = aplicarAccion(id, boton.dataset.accion, actor, datos);
    if (!r.ok) { avisoRechazo(r.error, ROLES[rol].etiqueta); return; }
    pintar(id);
    avisoTransicion(r, ROLES[rol].etiqueta);
  });
  pintar();
}

const estadoPersonalizadoAsignado = (sitio, rol) => Boolean(obtenerEstado(Number(sitio.estado))?.personalizado && accionSiguiente(sitio)?.roles.includes(rol));

// usuario: el de la sesión; sin él se usa el usuario por defecto del rol.
export const initTerrenoFlow = (rol, usuario = null) => iniciar(
  rol, usuario ?? rol,
  s => esPropio(usuario ?? rol, s) && (((s.estado >= 1 && s.estado <= 3) || (s.estado === 7 && s.observacionDestino === 'terreno')) || estadoPersonalizadoAsignado(s, rol)),
  'No tienes visitas programadas esta semana.'
);

export const initDibujanteFlow = (rol, usuario = null) => iniciar(
  rol, usuario ?? rol,
  s => esPropio(usuario ?? rol, s) && (((s.estado >= 4 && s.estado <= 5) || (s.estado === 7 && s.observacionDestino === 'dibujante')) || estadoPersonalizadoAsignado(s, rol)),
  'No tienes planos asignados por ahora.'
);
