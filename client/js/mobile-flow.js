// Vistas móviles de Terreno y Dibujante: tarjetas por sitio propio con la acción que su rol puede ejecutar.
import { ESTADOS, ACTORES, listarSitios, accionSiguiente, motivoBloqueo, aplicarAccion, registrarEvidencia } from './store.js';
import { ROLES, urlPara } from './roles.js';
import { esc, chip, checklistHtml, avisoTransicion, avisoRechazo } from './ui.js';

const metaHtml = s => `${esc(s.cliente)} · ${esc(s.tipo)} · Plazo ${s.plazo.slice(0, 5)}`;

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
    s.estado === 5 ? 'Plano enlazado. El jefe de área registra la entrega.' : 'En revisión: sin acciones pendientes para ti.'}</p>`;
  const visitaFallida = rol === 'terreno' && s.estado === 1
    ? '<button class="btn g" type="button" data-accion="visita_fallida">Registrar visita fallida</button>' : '';
  const acciones = `<div class="card-actions">${puede ? `<button class="btn" type="button" data-accion="${siguiente.id}">${esc(siguiente.etiqueta)}</button>` : bloqueo ? `<button class="btn" type="button" disabled>${esc(siguiente.etiqueta)}</button>` : ''}${visitaFallida}<a class="btn g" href="${urlPara('detalle.html', rol, { sitio: s.id })}">Ver detalle</a></div>`;
  return `
      <article class="card" data-sitio="${esc(s.id)}">
        <div class="card-heading"><b>${esc(s.id)} · ${esc(s.nombre)}</b>${chip(s.estado)}</div>
        <p class="text-sm text-muted mt-1">${metaHtml(s)}</p>
        ${checklistHtml(s, rol === 'terreno' ? 'Evidencias para entregar a revisión' : 'Requisitos de producción')}
        ${nota}${sinAccion}
        ${acciones}
      </article>`;
}

function iniciar(rol, filtro, vacio) {
  const lista = document.querySelector('[data-lista]');
  if (!lista) return;

  const pintar = idDestacado => {
    const sitios = listarSitios().filter(filtro);
    lista.innerHTML = sitios.length ? sitios.map(s => tarjeta(s, rol)).join('') : `<div class="card"><p class="text-sm text-muted">${vacio}</p></div>`;
    if (idDestacado) lista.querySelector(`[data-sitio="${CSS.escape(idDestacado)}"] .chip`)?.classList.add('chip-nuevo');
  };

  lista.addEventListener('click', e => {
    const boton = e.target.closest('[data-accion]');
    if (!boton) return;
    const id = boton.closest('[data-sitio]').dataset.sitio;
    const accion = boton.dataset.accion;
    if (accion === 'plano') {
      const selector = document.createElement('input');
      selector.type = 'file';
      selector.accept = '.dwg,.pdf,application/pdf,application/acad,application/octet-stream';
      selector.setAttribute('aria-label', 'Seleccionar plano PN');
      selector.addEventListener('change', () => {
        const archivo = selector.files?.[0];
        selector.remove();
        if (!archivo) return;
        const registro = registrarEvidencia(id, 'plano', archivo.name, rol);
        if (!registro.ok) { avisoRechazo(registro.error, ROLES[rol].etiqueta); return; }
        const r = aplicarAccion(id, accion, rol);
        if (!r.ok) { avisoRechazo(r.error, ROLES[rol].etiqueta); return; }
        pintar(id);
        avisoTransicion(r, ROLES[rol].etiqueta);
        window.dispatchEvent(new CustomEvent('egc:archivo-enlazado', { detail: { id, tipo: 'plano', nombre: archivo.name } }));
      });
      document.body.append(selector);
      selector.click();
      return;
    }
    const datos = accion === 'visita_fallida' ? { motivo: window.prompt('Indica el motivo de la visita fallida:')?.trim() } : {};
    const r = aplicarAccion(id, accion, rol, datos);
    if (!r.ok) { avisoRechazo(r.error, ROLES[rol].etiqueta); return; }
    pintar(id);
    avisoTransicion(r, ROLES[rol].etiqueta);
  });
  pintar();
}

export const initTerrenoFlow = rol => iniciar(
  rol,
  s => s.equipo === ACTORES.terreno && ((s.estado >= 1 && s.estado <= 3) || (s.estado === 7 && s.observacionDestino === 'terreno')),
  'No tienes visitas programadas esta semana.'
);

export const initDibujanteFlow = rol => iniciar(
  rol,
  s => s.dibujante === ACTORES.dibujante && ((s.estado >= 4 && s.estado <= 5) || (s.estado === 7 && s.observacionDestino === 'plano')),
  'No tienes planos asignados por ahora.'
);
