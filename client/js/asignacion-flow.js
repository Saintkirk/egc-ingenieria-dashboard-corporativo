import { buscarExistente, coordenadasPorComuna, normalizarCliente, registrarSitio, resolverCoordenadas, EQUIPOS, montoValido } from './store.js';
import { urlPara } from './roles.js';
const normalizar = valor => String(valor || '').trim().replace(/\s+/g, ' ').toUpperCase();
export const normalizarIdentidadAsignacion = ({ cliente, nemonico, alternativa, intento }) => ({
  cliente: normalizarCliente(cliente),
  nemonico: normalizar(nemonico),
  alternativa: normalizar(alternativa),
  intento: Number(intento),
});
export const fechaLocalISO = (fecha = new Date()) => [
  String(fecha.getFullYear()).padStart(4, '0'),
  String(fecha.getMonth() + 1).padStart(2, '0'),
  String(fecha.getDate()).padStart(2, '0'),
].join('-');

export const inicializarFechaCalendario = (input, fecha = new Date()) => {
  if (input && !input.value) input.value = fechaLocalISO(fecha);
};

export function initAsignacionFlow(rol = 'jefe') {
  const form = document.getElementById('form-asignacion'); const cliente = document.getElementById('cliente'); const nemonico = document.getElementById('nemonico'); const alternativa = document.getElementById('alternativa'); const intento = document.getElementById('intento'); const codigo = document.getElementById('codigo'); const nombre = document.getElementById('nombre'); const tipo = document.getElementById('tipo'); const comuna = document.getElementById('comuna'); const equipo = document.getElementById('equipo'); const plazo = document.getElementById('plazo'); const latitud = document.getElementById('latitud'); const longitud = document.getElementById('longitud'); const elevacion = document.getElementById('elevacion'); const aviso = document.getElementById('aviso-duplicado'); const guardar = document.getElementById('guardar');
  if (!form || !aviso) return;
  // Los equipos salen del catálogo de usuarios, no de opciones fijas en el HTML.
  if (equipo) equipo.innerHTML = EQUIPOS.map(nombre => `<option>${nombre}</option>`).join('');
  inicializarFechaCalendario(plazo);
  const sincronizarCoordenadasPorComuna = () => {
    const sugeridas = coordenadasPorComuna(comuna?.value);
    if (!sugeridas) return;
    if (latitud) latitud.value = String(sugeridas.latitud);
    if (longitud) longitud.value = String(sugeridas.longitud);
    if (elevacion) elevacion.value = String(sugeridas.elevacion);
  };
  comuna?.addEventListener('change', sincronizarCoordenadasPorComuna);
  comuna?.addEventListener('input', sincronizarCoordenadasPorComuna);

  const identidad = () => normalizarIdentidadAsignacion({ cliente: cliente?.value, nemonico: nemonico?.value, alternativa: alternativa?.value, intento: intento?.value });
  const mostrar = (mensaje, tipoAviso = 'aviso') => { aviso.className = 'warn'; aviso.style.borderColor = tipoAviso === 'error' ? 'var(--alerta)' : ''; aviso.textContent = mensaje; aviso.hidden = false; };
  const ocultar = () => { aviso.hidden = true; aviso.textContent = ''; };
  const validarDuplicado = () => {
    const i = identidad();
    const existente = i.cliente && i.nemonico && i.alternativa && i.intento > 0 ? buscarExistente(i) : null;
    if (existente) {
      mostrar(`Ya existe ${i.cliente} · ${i.nemonico} · alternativa ${i.alternativa} · intento ${i.intento} (${existente.nombre}, ${existente.estado}). Crea una alternativa o intento nuevo.`);
      guardar.disabled = true;
      guardar.setAttribute('aria-disabled', 'true');
      return false;
    }
    ocultar();
    guardar.disabled = false;
    guardar.removeAttribute('aria-disabled');
    return true;
  };
  [cliente, nemonico, alternativa, intento].forEach(el => {
    el?.addEventListener('input', validarDuplicado);
    el?.addEventListener('change', validarDuplicado);
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const i = identidad();
    if (!['Entel', 'WOM'].includes(i.cliente) || !i.nemonico || !i.alternativa || !Number.isInteger(i.intento) || i.intento < 1 || !nombre.value.trim() || !plazo?.value || !tipo?.value || !comuna?.value.trim() || !['EQUIPO A', 'EQUIPO B'].includes(normalizar(equipo?.value))) {
      mostrar('Completa cliente, nemónico, alternativa, intento, nombre, tipo, comuna y fecha tentativa de visita.', 'error');
      return;
    }
    const monto = document.getElementById('monto');
    if (!montoValido(monto?.value ?? '')) {
      mostrar('El monto a facturar debe ser un número entero positivo, o quedar vacío.', 'error');
      monto?.focus();
      return;
    }
    const latRaw = String(latitud?.value ?? '').trim();
    const lngRaw = String(longitud?.value ?? '').trim();
    if ((latRaw && (!Number.isFinite(Number(latRaw)) || Number(latRaw) < -90 || Number(latRaw) > 90))
      || (lngRaw && (!Number.isFinite(Number(lngRaw)) || Number(lngRaw) < -180 || Number(lngRaw) > 180))) {
      mostrar('Ingresa coordenadas válidas (latitud entre -90 y 90, longitud entre -180 y 180).', 'error');
      return;
    }
    if (!validarDuplicado()) return;
    const coords = resolverCoordenadas({
      comuna: comuna.value.trim(),
      latitud: latRaw ? Number(latRaw) : undefined,
      longitud: lngRaw ? Number(lngRaw) : undefined,
      elevacion: String(elevacion?.value ?? '').trim() ? Number(elevacion.value) : undefined,
    });
    const id = normalizar(codigo?.value) || String(7000 + (Date.now() % 1000)).padStart(4, '0');
    const sitio = registrarSitio({ id, nombre: nombre.value.trim(), cliente: i.cliente, nemonico: i.nemonico, alternativa: i.alternativa, intento: i.intento, tipo: tipo.value, comuna: comuna.value.trim(), equipo: equipo.value, plazo: plazo.value, montoFacturar: monto?.value || null, ...coords });
    location.href = urlPara('panel.html', rol, { nuevo: sitio.id });
  });
  validarDuplicado();
}
