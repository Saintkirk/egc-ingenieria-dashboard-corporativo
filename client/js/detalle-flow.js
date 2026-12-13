import {
  ESTADOS, DIBUJANTES, EQUIPOS, formatearMonto, reagendarVisita, editarSitio, puedeEditarCampo, listarEstados, listarSitios, obtenerSitio, obtenerEstadoOperativo,
  accionSiguiente, accionesAlternativas, motivoBloqueo, esPropio, aplicarAccion, registrarEvidencia, requisitosSitio,
} from './store.js';
import { ROLES, urlPara } from './roles.js';
import { todayIso } from '../../shared/workflow.ts';
import { esc, chip, checklistHtml, avisoTransicion, avisoRechazo, mostrarAviso, mostrarAccesoDenegado } from './ui.js';

const sitioPorDefecto = (rol, actor = rol) => (rol === 'terreno' || rol === 'dibujante') ? listarSitios().find(s => esPropio(actor, s))?.id : '0431';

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
// actor: usuario de la sesión; si se omite se usa el usuario por defecto del rol.
export const puedeRegistrarEvidencia = (rol, tipo, sitio, actor = rol) => {
  const estado = Number(sitio.estado);
  const asignado = rol === 'jefe' || (rol === 'revisor' && tipo === 'fotomontaje') || (['terreno', 'dibujante'].includes(rol) && esPropio(actor, sitio));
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
const evidenciasHtml = (rol, sitio, actor = rol) => {
  const req = requisitosSitio(sitio);
  return `<div class="evidence-list">${EVIDENCIAS.map(([tipo, label]) => {
    const registrado = Boolean(sitio.evidencias?.[tipo]);
    const obligatorio = tipo === 'fotomontaje' ? sitio.cliente === 'WOM' && sitio.tipo === 'TSS Nuevo' : ['fotografias', 'croquis', 'informe'].includes(tipo);
    if (!obligatorio && !registrado) return '';
    return `<div class="evidence-row"><span><b>${esc(label)}</b><small>${registrado ? esc(sitio.archivos?.find(a => a.tipo === tipo)?.nombre || 'Registro persistido') : 'Pendiente'}</small></span>${registrado ? '<span class="status-ok">Registrado</span>' : puedeRegistrarEvidencia(rol, tipo, sitio, actor) ? `<button class="btn g" type="button" data-evidencia="${tipo}">Registrar</button>` : '<span class="text-sm text-muted">Pendiente de otro rol</span>'}</div>`;
  }).join('')}</div>`;
};

// Formulario de edición del jefe. La identidad del sitio es de solo lectura;
// tipo y equipo se bloquean después de la visita (la regla vive en store.js).
const TIPOS_VISITA = ['TSS Nuevo', 'Survey', 'LVES', 'Drone'];
const edicionHtml = sitio => {
  const bloqueo = campo => puedeEditarCampo(sitio, campo) ? '' : ' disabled title="Solo antes de registrar la visita"';
  const opciones = (lista, actual) => lista.map(valor => `<option${valor === actual ? ' selected' : ''}>${esc(valor)}</option>`).join('');
  const notaBloqueo = puedeEditarCampo(sitio, 'tipo') ? '' : '<p class="text-sm text-muted mt-1">Tipo de visita y equipo ya no se cambian: la visita está registrada.</p>';
  return `<details class="mt-3" data-edicion><summary><b>Editar datos del sitio</b></summary><form class="mt-2" data-form-edicion novalidate>
    <p class="text-sm text-muted">La identidad (cliente, nemónico, alternativa e intento) no se edita: evita sitios duplicados.</p>${notaBloqueo}
    <div class="flex gap-2 mt-2 flex-wrap">
      <label class="text-sm">Nombre<input class="in" name="nombre" maxlength="80" required value="${esc(sitio.nombre ?? '')}"></label>
      <label class="text-sm">Comuna / región<input class="in" name="comuna" maxlength="80" required value="${esc(sitio.comuna ?? '')}"></label>
      <label class="text-sm">Tipo de visita<select class="in" name="tipo"${bloqueo('tipo')}>${opciones(TIPOS_VISITA, sitio.tipo)}</select></label>
      <label class="text-sm">Equipo<select class="in" name="equipo"${bloqueo('equipo')}>${opciones(EQUIPOS, sitio.equipo)}</select></label>
      <label class="text-sm">Monto a facturar (CLP)<input class="in" name="montoFacturar" type="number" min="1" step="1" inputmode="numeric" value="${Number(sitio.montoFacturar) > 0 ? Number(sitio.montoFacturar) : ''}" placeholder="Sin monto"></label>
    </div>
    <div class="flex gap-2 mt-2 flex-wrap"><button class="btn" type="submit">Guardar cambios</button></div>
  </form></details>`;
};

const datosHtml = (rol, sitio, actor = rol) => {
  const revision = sitio.revision ? `${sitio.revision.resultado === 'aprobado' ? 'Aprobado' : 'Observado'} ${sitio.revision.fecha}` : (obtenerEstadoOperativo(sitio) ?? -1) >= 3 ? 'Pendiente de revisión' : 'Aún sin informe';
  return `<b>Datos del sitio</b><p class="mt-2"><b>Identidad:</b> ${esc(sitio.cliente)} · ${esc(sitio.nemonico || sitio.id)} · alt. ${esc(sitio.alternativa || 'A')} · intento ${esc(sitio.intento || 1)}</p><p class="mt-1"><b>Tipo de visita:</b> ${esc(sitio.tipo)}</p><p class="mt-1"><b>Comuna / región:</b> ${esc(sitio.comuna)}</p><p class="mt-1"><b>Visita:</b> ${sitio.visitaRealizada ? `realizada el ${esc(sitio.visitaRealizada)}` : `programada para ${esc(sitio.visitaProgramada ?? 'sin fecha')}`}</p><p class="mt-1"><b>Plazo:</b> ${esc(sitio.plazo)} ${sitio.visitaRealizada ? '(visita + 7 días)' : '(proyectado desde la fecha programada)'}${sitio.atraso ? ' · <span class="late">con atraso</span>' : ''}</p><p class="mt-1"><b>Equipo de terreno:</b> ${esc(sitio.equipo)}</p><p class="mt-1"><b>Revisión:</b> ${esc(revision)}</p><p class="mt-1"><b>Dibujante:</b> ${esc(sitio.dibujante ?? 'Sin asignar')}</p>${sitio.observacion ? `<p class="mt-1"><b>Observación:</b> ${esc(sitio.observacion)}</p>` : ''}${checklistHtml(sitio)}<b class="mt-3" style="display:block">Evidencias y archivos</b>${evidenciasHtml(rol, sitio, actor)}${rol === 'jefe' ? `<p class="mt-3"><b>Monto a facturar:</b> ${Number(sitio.montoFacturar) > 0 ? `${formatearMonto(sitio.montoFacturar)} CLP` : 'Sin monto · cárgalo en «Editar datos del sitio»'}</p>${edicionHtml(sitio)}` : ''}`;
};

const historialHtml = sitio => [...(sitio.historial ?? [])].reverse().map((item, i) => `<p class="${i ? 'mt-1' : 'mt-2'}">${esc(item.fecha)} · ${esc(item.texto)}${item.estado === null ? '' : ` → <b>${esc(ESTADOS[item.estado] ?? 'Estado')}</b>`}</p>`).join('');
// Fecha y equipo de la visita: los usa «Programar visita» y el bloque «Reagendar».
const programacionHtml = (sitio, prefijo) => {
  const hoyIso = todayIso();
  const fecha = sitio.visitaProgramada && sitio.visitaProgramada >= hoyIso ? sitio.visitaProgramada : hoyIso;
  return `<div class="flex gap-2 mt-2 flex-wrap"><label class="text-sm">Fecha de la visita<input class="in" type="date" data-${prefijo}-fecha value="${esc(fecha)}" min="${hoyIso}" required></label><label class="text-sm">Equipo de terreno<select class="in" data-${prefijo}-equipo>${EQUIPOS.map(nombre => `<option${sitio.equipo === nombre ? ' selected' : ''}>${esc(nombre)}</option>`).join('')}</select></label></div>`;
};
const reagendarHtml = (rol, sitio) => rol === 'jefe' && Number(sitio.estado) === 1
  ? `<div class="mt-3"><b>Reagendar visita</b><p class="text-sm text-muted mt-1">Programada para ${esc(sitio.visitaProgramada ?? 'sin fecha')} · ${esc(sitio.equipo)}. El plazo proyectado se recalcula con la nueva fecha.</p>${programacionHtml(sitio, 'reagendar')}<div class="flex gap-2 mt-2 flex-wrap"><button class="btn g" type="button" data-reagendar>Reagendar visita</button></div></div>`
  : '';

const accionesHtml = (rol, sitio, actor = rol) => {
  const { etiqueta, inicio } = ROLES[rol];
  const siguiente = accionSiguiente(sitio);
  const alternativas = accionesAlternativas(rol, sitio);
  let principal;
  if (rol === 'revisor' && !siguiente?.personalizada) {
    principal = `<p class="text-sm text-muted mt-2">El fotomontaje se registra aquí o desde el detalle antes de entregar. El dictamen se ejecuta desde la bandeja.</p><div class="flex gap-2 mt-2 flex-wrap"><a class="btn" href="${urlPara('revisor.html', rol)}">Ir a Revisión</a></div>`;
  } else if (siguiente?.roles.includes(rol)) {
    const bloqueo = motivoBloqueo(actor, sitio, siguiente);
    const montoPendiente = ['facturar', 'facturar_fallida'].includes(siguiente.id) && bloqueo?.includes('monto positivo');
    const montoHtml = ['facturar', 'facturar_fallida'].includes(siguiente.id)
      ? `<label class="text-sm mt-2" style="display:block">${siguiente.id === 'facturar_fallida' ? 'Tarifa de visita fallida' : 'Monto a facturar'} (CLP)<input class="in" type="number" min="1" step="1" inputmode="numeric" data-monto-facturar value="${Number(sitio.montoFacturar) > 0 ? Number(sitio.montoFacturar) : ''}" required></label>` : siguiente.id === 'dibujante'
        ? `<label class="text-sm mt-2" style="display:block">Dibujante asignado<select class="in" data-dibujante required><option value="">Selecciona un dibujante…</option>${DIBUJANTES.map(nombre => `<option value="${esc(nombre)}"${sitio.dibujante === nombre ? ' selected' : ''}>${esc(nombre)}</option>`).join('')}</select></label>` : siguiente.id === 'programar' ? programacionHtml(sitio, 'programar') : siguiente.id === 'visita' ? `<label class="text-sm mt-2" style="display:block">Fecha de la visita<input class="in" type="date" data-fecha-visita value="${todayIso()}" max="${todayIso()}" required></label>` : '';
    principal = bloqueo && !montoPendiente
      ? `<div class="flex gap-2 mt-2 flex-wrap"><button class="btn" type="button" disabled>${esc(siguiente.etiqueta)}</button></div><p class="text-sm text-muted mt-1">No disponible: ${esc(bloqueo)}</p>`
      : `${montoHtml}<div class="flex gap-2 mt-2 flex-wrap"><button class="btn" type="button" data-accion="${esc(siguiente.id)}">${esc(siguiente.etiqueta)}</button></div><p class="text-sm text-muted mt-1">${esc(ESTADOS[siguiente.desde] ?? 'Etapa personalizada')} → ${esc(ESTADOS[siguiente.hacia] ?? 'Siguiente etapa')}</p>`;
  } else {
    principal = `<p class="text-sm text-muted mt-2">Sin acciones para tu rol en «${esc(ESTADOS[sitio.estado] ?? 'Estado personalizado')}».</p>`;
  }
  const excepcionesHtml = alternativas.length ? `<div class="mt-3"><b>Acciones excepcionales del Jefe</b><div class="flex gap-2 mt-2 flex-wrap">${alternativas.map(accion => `<button class="btn g" type="button" data-accion="${esc(accion.id)}">${esc(accion.etiqueta)}</button>`).join('')}</div><small class="text-sm text-muted">Se solicitará un motivo antes de registrar una excepción.</small></div>` : '';
  return `<b class="mt-3" style="display:block">Acciones disponibles para tu rol (${esc(etiqueta)})</b>${principal}${reagendarHtml(rol, sitio)}${excepcionesHtml}<div class="flex gap-2 mt-2 flex-wrap"><button class="btn g" type="button" data-drive>Ver archivos registrados</button><a class="btn g" href="${urlPara(inicio, rol)}">${rol === 'jefe' ? 'Volver al panel' : 'Volver a mi inicio'}</a></div>`;
};

export function initDetalleFlow(rol, usuario = null) {
  const actor = usuario ?? rol;
  const params = new URLSearchParams(location.search);
  const id = params.get('sitio') ?? sitioPorDefecto(rol, actor);
  const sitio = id ? obtenerSitio(id) : null;
  const { etiqueta, inicio } = ROLES[rol];
  if (!sitio) { mostrarAccesoDenegado(etiqueta, 'No hay un sitio disponible para mostrar con tu rol.', urlPara(inicio, rol), 'Ir a mi inicio'); return; }
  if (!esPropio(actor, sitio)) { mostrarAccesoDenegado(etiqueta, `El sitio ${sitio.id} no es de tu alcance.`, urlPara(inicio, rol), 'Volver a mi inicio'); return; }

  const pintar = () => {
    const estadoActual = listarEstados().find(estado => estado.index === Number(sitio.estado));
    document.title = `Detalle del sitio ${sitio.id} · EGC Ingeniería`;
    document.querySelector('.top h1').textContent = `Sitio ${sitio.id} · ${sitio.nombre}`;
    document.getElementById('detalle-estado').innerHTML = chip(sitio.estado, { atraso: sitio.atraso });
    const progreso = document.getElementById('detalle-pasos');
    progreso.setAttribute('aria-label', `Progreso del sitio: etapa ${String(estadoActual?.posicion ?? 1).padStart(2, '0')} de ${listarEstados().length}, ${estadoActual?.nombre ?? 'Estado desconocido'}.`);
    progreso.innerHTML = pasosHtml(sitio);
    const pasoActual = progreso.querySelector('[aria-current="step"]');
    if (pasoActual) requestAnimationFrame(() => { const left = progreso.scrollLeft + pasoActual.getBoundingClientRect().left - progreso.getBoundingClientRect().left; progreso.scrollLeft = Math.max(0, Math.min(left - (progreso.clientWidth - pasoActual.clientWidth) / 2, progreso.scrollWidth - progreso.clientWidth)); });
    document.getElementById('detalle-datos').innerHTML = datosHtml(rol, sitio, actor);
    document.getElementById('detalle-historial').innerHTML = `<b>Historial</b>${historialHtml(sitio)}${accionesHtml(rol, sitio, actor)}`;

    document.querySelectorAll('[data-evidencia]').forEach(button => button.addEventListener('click', () => {
      const tipo = button.dataset.evidencia;
      const result = registrarEvidencia(sitio.id, tipo, `${tipo}-${sitio.id}-v1`, actor);
      if (!result.ok) return avisoRechazo(result.error, etiqueta);
      Object.assign(sitio, result.sitio); pintar();
      mostrarAviso({ titulo: 'Evidencia registrada', texto: `${tipo} quedó persistido para este sitio.`, detalle: 'El avance de estado se habilita cuando se cumplen los requisitos.' });
    }));
    document.querySelectorAll('[data-accion]').forEach(button => button.addEventListener('click', event => {
      const accion = event.currentTarget.dataset.accion;
      const requiereMotivo = ['anular', 'anular_programado', 'visita_fallida', 'visita_fallida_visitado'].includes(accion);
      const monto = document.querySelector('[data-monto-facturar]')?.value;
      const detalles = requiereMotivo ? { motivo: window.prompt('Indica el motivo para registrar esta excepción:')?.trim() }
        : ['facturar', 'facturar_fallida'].includes(accion) ? { montoFacturar: monto }
          : accion === 'dibujante' ? { dibujante: document.querySelector('[data-dibujante]')?.value }
            : accion === 'visita' ? { fechaVisita: document.querySelector('[data-fecha-visita]')?.value }
              : accion === 'programar' ? { fechaProgramada: document.querySelector('[data-programar-fecha]')?.value, equipo: document.querySelector('[data-programar-equipo]')?.value } : {};
      const result = aplicarAccion(sitio.id, accion, actor, detalles);
      if (!result.ok) return avisoRechazo(result.error, etiqueta);
      Object.assign(sitio, result.sitio); pintar(); avisoTransicion(result, etiqueta, result.remote);
    }));
    document.querySelector('[data-form-edicion]')?.addEventListener('submit', event => {
      event.preventDefault();
      const form = event.currentTarget;
      // Los campos bloqueados no se envían: solo viaja lo que el jefe puede cambiar.
      const cambios = Object.fromEntries([...new FormData(form).entries()]);
      const result = editarSitio(sitio.id, cambios, actor);
      if (!result.ok) return avisoRechazo(result.error, etiqueta);
      Object.assign(sitio, result.sitio); pintar();
      mostrarAviso({ titulo: 'Sitio actualizado', texto: `Se guardaron ${result.cambios.length} cambio(s).`, detalle: 'El cambio quedó en el historial del sitio.' });
    });
    document.querySelector('[data-reagendar]')?.addEventListener('click', () => {
      const result = reagendarVisita(sitio.id, { fecha: document.querySelector('[data-reagendar-fecha]')?.value, equipo: document.querySelector('[data-reagendar-equipo]')?.value }, actor);
      if (!result.ok) return avisoRechazo(result.error, etiqueta);
      Object.assign(sitio, result.sitio); pintar();
      mostrarAviso({ titulo: 'Visita reagendada', texto: `Nueva fecha: <b>${esc(sitio.visitaProgramada)}</b> · ${esc(sitio.equipo)}`, detalle: `Plazo proyectado: ${esc(sitio.plazo)}.` });
    });
    document.querySelector('[data-drive]')?.addEventListener('click', () => mostrarAviso({ titulo: 'Archivos del sitio', texto: `${(sitio.archivos ?? []).length} registro(s) persistido(s) en el expediente.`, detalle: 'No se requiere Google Drive.' }));
  };
  pintar();
}
