// Centro de notificaciones operativas por rol (coherente con entidad `notificacion`).
import {
  ACTORES, listarSitios, obtenerEquipoTerrenoActivo,
  tiempoRestanteReversionFallida,
} from './store.js';
import { urlPara } from './roles.js';
import { esc } from './ui.js';
import { ICONS, svgIcon } from './icons.js';

export const CLAVE_NOTIF_LEIDAS = 'egc-notif-leidas';

const SEVERIDAD_ORDEN = { alta: 0, media: 1, info: 2 };

export function obtenerLeidas(storage = globalThis.localStorage) {
  try {
    const bruto = storage?.getItem(CLAVE_NOTIF_LEIDAS);
    const arr = bruto ? JSON.parse(bruto) : [];
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
  } catch {
    return new Set();
  }
}

export function guardarLeidas(setIds, storage = globalThis.localStorage) {
  try {
    storage?.setItem(CLAVE_NOTIF_LEIDAS, JSON.stringify([...setIds]));
  } catch { /* almacenamiento no disponible */ }
}

export function generarNotificacionesRol(rol, sitios = listarSitios(), { ahora = Date.now(), equipoTerreno = obtenerEquipoTerrenoActivo(), dibujanteNombre = ACTORES.dibujante } = {}) {
  if (!rol) return [];
  const lista = Array.isArray(sitios) ? sitios : [];
  const items = [];
  const push = (tipo, severidad, sitio, titulo, detalle, destino = 'detalle.html') => {
    const href = destino === 'detalle.html'
      ? urlPara('detalle.html', rol, { sitio: sitio.id })
      : urlPara(destino, rol);
    items.push({
      id: `${rol}:${tipo}:${sitio.id}:${sitio.estado}`,
      tipo,
      severidad,
      sitioId: sitio.id,
      titulo,
      detalle,
      href,
    });
  };

  if (rol === 'jefe') {
    lista.forEach(s => {
      const estado = Number(s.estado);
      if (estado === 14) {
        const restMs = tiempoRestanteReversionFallida(s, ahora);
        const notaVentana = restMs > 0
          ? `Terreno aún tiene ${Math.max(1, Math.ceil(restMs / 60000))} min para revertir.`
          : 'Lista para evaluar facturación de tarifa zonal.';
        push('visita_fallida', 'alta', s, `Visita fallida · ${s.id} ${s.nombre}`, `${s.motivoVisitaFallida || 'Sin motivo'}. ${notaVentana}`);
      } else if (s.atraso) {
        push('atraso', 'alta', s, `Atraso de plazo · ${s.id} ${s.nombre}`, `Plazo ${s.plazo} vencido · Responsable actual: ${s.responsable}.`);
      }
      if (estado === 11) {
        push('listo_facturar', 'media', s, `Listo para facturar · ${s.id} ${s.nombre}`, `Aprobado por ${s.cliente}; ingresa el monto para cerrar el ciclo.`);
      } else if ([0, 3, 5].includes(estado)) {
        const accion = estado === 0 ? 'Programar visita' : estado === 5 ? 'Enviar expediente a revisión' : ['TSS Nuevo', 'Survey'].includes(s.tipo) ? 'Asignar dibujante' : 'Enviar a revisión directa';
        push('pendiente_jefe', 'info', s, `Acción pendiente · ${s.id} ${s.nombre}`, `${accion} (${s.cliente} · ${s.tipo}).`);
      }
    });
  } else if (rol === 'revisor') {
    lista.forEach(s => {
      const estado = Number(s.estado);
      if (estado === 6) {
        push('en_revision', 'alta', s, `Expediente en revisión · ${s.id} ${s.nombre}`, `${s.cliente} · ${s.tipo} listo para dictamen interno.`, 'revisor.html');
      } else if (estado === 10) {
        push('obs_cliente', 'alta', s, `Observación del cliente · ${s.id} ${s.nombre}`, s.observacion || 'Derivar corrección al responsable.', 'revisor.html');
      } else if (estado === 8) {
        push('entrega', 'media', s, `Listo para entrega · ${s.id} ${s.nombre}`, `Aprobado internamente; registrar entrega a ${s.cliente}.`, 'revisor.html');
      } else if (estado === 9) {
        push('respuesta_cliente', 'info', s, `Esperando respuesta · ${s.id} ${s.nombre}`, `Entregado a ${s.cliente}; registrar aprobación u observación.`, 'revisor.html');
      }
    });
  } else if (rol === 'terreno') {
    lista.filter(s => s.equipo === equipoTerreno).forEach(s => {
      const estado = Number(s.estado);
      if (estado === 7 && s.observacionDestino === 'terreno') {
        push('correccion', 'alta', s, `Corrección asignada · ${s.id} ${s.nombre}`, s.observacion || 'Revisar observaciones y actualizar evidencias.');
      }
      const restMs = tiempoRestanteReversionFallida(s, ahora);
      if (restMs > 0) {
        const mins = Math.max(1, Math.ceil(restMs / 60000));
        push('ventana_fallida', 'media', s, `Ventana de reversión · ${s.id} ${s.nombre}`, `Quedan ${mins} min hábiles para revertir la visita fallida.`);
      }
      if (s.atraso && [1, 2].includes(estado)) {
        push('atraso_terreno', 'alta', s, `Visita atrasada · ${s.id} ${s.nombre}`, `Plazo ${s.plazo} vencido (${s.comuna}).`);
      } else if (estado === 1) {
        push('programada', 'info', s, `Visita programada · ${s.id} ${s.nombre}`, `${s.cliente} · ${s.tipo} en ${s.comuna}.`);
      } else if (estado === 2) {
        push('evidencias', 'media', s, `Evidencias pendientes · ${s.id} ${s.nombre}`, 'Carga fotografías, croquis e informe para completar la etapa.');
      }
    });
  } else if (rol === 'dibujante') {
    lista.filter(s => s.dibujante === dibujanteNombre).forEach(s => {
      const estado = Number(s.estado);
      if (estado === 7 && s.observacionDestino === 'dibujante') {
        push('correccion_plano', 'alta', s, `Corrección de plano · ${s.id} ${s.nombre}`, s.observacion || 'Atender observación sobre el plano PN.');
      } else if (estado === 4) {
        push('plano_pendiente', 'media', s, `Plano PN pendiente · ${s.id} ${s.nombre}`, `${s.cliente} · ${s.tipo} · Plazo ${s.plazo}.`);
      }
    });
  }

  return items.sort((a, b) => (SEVERIDAD_ORDEN[a.severidad] ?? 9) - (SEVERIDAD_ORDEN[b.severidad] ?? 9));
}

export function renderCentroNotificacionesHtml(rol, sitios = listarSitios(), { storage = globalThis.localStorage, ahora = Date.now(), equipoTerreno = obtenerEquipoTerrenoActivo(), dibujanteNombre = ACTORES.dibujante } = {}) {
  if (!rol) return '';
  const items = generarNotificacionesRol(rol, sitios, { ahora, equipoTerreno, dibujanteNombre });
  const leidas = obtenerLeidas(storage);
  const noLeidas = items.filter(item => !leidas.has(item.id)).length;
  const badgeHtml = noLeidas > 0 ? `<span class="notif-badge" data-notif-badge>${noLeidas}</span>` : '';

  const listaHtml = items.length
    ? `<ul class="notif-list">${items.map(item => {
      const esLeida = leidas.has(item.id);
      return `<li class="notif-item notif-item--${item.severidad}${esLeida ? ' is-read' : ''}">
        <a class="notif-item-link" href="${esc(item.href)}" data-notif-id="${esc(item.id)}">
          <span class="notif-dot" aria-hidden="true"></span>
          <span class="notif-copy">
            <strong>${esc(item.titulo)}</strong>
            <small>${esc(item.detalle)}</small>
          </span>
        </a>
      </li>`;
    }).join('')}</ul>`
    : '<p class="notif-empty">Sin notificaciones pendientes para tu perfil.</p>';

  return `<div class="notif-center" data-notif-center>
    <button type="button" class="notif-trigger" data-notif-trigger aria-expanded="false" aria-haspopup="true" aria-label="Notificaciones (${noLeidas} sin leer)">
      ${svgIcon(ICONS.bell, 'notif-trigger__icon')}
      <span class="notif-trigger__label">Alertas</span>
      ${badgeHtml}
    </button>
    <div class="notif-popover" data-notif-popover role="region" aria-label="Centro de notificaciones" hidden>
      <div class="notif-popover-head">
        <strong>Notificaciones (${items.length})</strong>
        ${noLeidas > 0 ? '<button type="button" class="notif-mark-all" data-notif-mark-all>Marcar leídas</button>' : '<span class="notif-all-read">Al día</span>'}
      </div>
      ${listaHtml}
    </div>
  </div>`;
}

let rolActualNotif = null;
let usuarioActualNotif = null;
const documentosVinculados = new WeakSet();

const opcionesUsuarioNotif = usuario => ({
  equipoTerreno: usuario?.equipo || obtenerEquipoTerrenoActivo(),
  dibujanteNombre: usuario?.rol === 'dibujante' && usuario?.nombre ? usuario.nombre : ACTORES.dibujante,
});

export function actualizarNotificaciones(rol = rolActualNotif, doc = globalThis.document, usuario = usuarioActualNotif) {
  if (!rol || !doc) return;
  rolActualNotif = rol;
  if (usuario !== undefined) usuarioActualNotif = usuario;
  const contenedor = doc.querySelector('[data-notif-slot]');
  if (!contenedor) return;
  const abierto = Boolean(contenedor.querySelector('[data-notif-popover]') && !contenedor.querySelector('[data-notif-popover]').hidden);
  contenedor.innerHTML = renderCentroNotificacionesHtml(rol, listarSitios(), opcionesUsuarioNotif(usuarioActualNotif));
  if (abierto) {
    const trigger = contenedor.querySelector('[data-notif-trigger]');
    const popover = contenedor.querySelector('[data-notif-popover]');
    if (trigger && popover) {
      trigger.setAttribute('aria-expanded', 'true');
      popover.hidden = false;
    }
  }
}

export function initNotificaciones(rol, doc = globalThis.document, usuario = null) {
  if (!rol || !doc) return;
  rolActualNotif = rol;
  usuarioActualNotif = usuario;
  actualizarNotificaciones(rol, doc, usuario);
  if (documentosVinculados.has(doc)) return;
  documentosVinculados.add(doc);

  doc.addEventListener('click', event => {
    const slot = doc.querySelector('[data-notif-slot]');
    if (!slot) return;
    const trigger = event.target?.closest?.('[data-notif-trigger]');
    const popover = slot.querySelector('[data-notif-popover]');
    if (trigger && popover) {
      const abrir = popover.hidden;
      popover.hidden = !abrir;
      trigger.setAttribute('aria-expanded', String(abrir));
      return;
    }
    const markAll = event.target?.closest?.('[data-notif-mark-all]');
    if (markAll) {
      const leidas = obtenerLeidas();
      generarNotificacionesRol(rolActualNotif, listarSitios(), opcionesUsuarioNotif(usuarioActualNotif)).forEach(item => leidas.add(item.id));
      guardarLeidas(leidas);
      actualizarNotificaciones(rolActualNotif, doc, usuarioActualNotif);
      return;
    }
    const itemLink = event.target?.closest?.('[data-notif-id]');
    if (itemLink) {
      const leidas = obtenerLeidas();
      leidas.add(itemLink.dataset.notifId);
      guardarLeidas(leidas);
      return;
    }
    if (popover && !popover.hidden && !slot.contains(event.target)) {
      popover.hidden = true;
      slot.querySelector('[data-notif-trigger]')?.setAttribute('aria-expanded', 'false');
    }
  });

  doc.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const slot = doc.querySelector('[data-notif-slot]');
    const popover = slot?.querySelector('[data-notif-popover]');
    if (popover && !popover.hidden) {
      popover.hidden = true;
      const trigger = slot.querySelector('[data-notif-trigger]');
      trigger?.setAttribute('aria-expanded', 'false');
      trigger?.focus();
    }
  });
}
