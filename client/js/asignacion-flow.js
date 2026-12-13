import { buscarExistente, registrarSitio, EQUIPOS, montoValido } from './store.js';
import { urlPara } from './roles.js';
const normalizar = valor => String(valor || '').trim().replace(/\s+/g, ' ').toUpperCase();
export const fechaLocalISO = (fecha = new Date()) => [
  String(fecha.getFullYear()).padStart(4, '0'),
  String(fecha.getMonth() + 1).padStart(2, '0'),
  String(fecha.getDate()).padStart(2, '0'),
].join('-');

export const inicializarFechaCalendario = (input, fecha = new Date()) => {
  if (input && !input.value) input.value = fechaLocalISO(fecha);
};

export function initAsignacionFlow(rol = 'jefe') {
  const form = document.getElementById('form-asignacion'); const cliente = document.getElementById('cliente'); const nemonico = document.getElementById('nemonico'); const alternativa = document.getElementById('alternativa'); const intento = document.getElementById('intento'); const codigo = document.getElementById('codigo'); const nombre = document.getElementById('nombre'); const tipo = document.getElementById('tipo'); const comuna = document.getElementById('comuna'); const equipo = document.getElementById('equipo'); const plazo = document.getElementById('plazo'); const aviso = document.getElementById('aviso-duplicado'); const guardar = document.getElementById('guardar');
  if (!form || !aviso) return;
  // Los equipos salen del catálogo de usuarios, no de opciones fijas en el HTML.
  if (equipo) equipo.innerHTML = EQUIPOS.map(nombre => `<option>${nombre}</option>`).join('');
  inicializarFechaCalendario(plazo);
  const identidad = () => ({ cliente: normalizar(cliente?.value), nemonico: normalizar(nemonico?.value), alternativa: normalizar(alternativa?.value), intento: Number(intento?.value) });
  const mostrar = (mensaje, tipoAviso = 'aviso') => { aviso.className = 'warn'; aviso.style.borderColor = tipoAviso === 'error' ? 'var(--alerta)' : ''; aviso.textContent = mensaje; aviso.hidden = false; };
  const ocultar = () => { aviso.hidden = true; aviso.textContent = ''; };
  const validarDuplicado = () => { const i = identidad(); const existente = i.cliente && i.nemonico && i.alternativa && i.intento > 0 ? buscarExistente(i) : null; if (existente) { mostrar(`Ya existe ${i.cliente} · ${i.nemonico} · alternativa ${i.alternativa} · intento ${i.intento} (${existente.nombre}, ${existente.estado}). Crea una alternativa o intento nuevo.`); guardar.setAttribute('aria-disabled', 'true'); guardar.style.opacity = '.55'; return false; } ocultar(); guardar.removeAttribute('aria-disabled'); guardar.style.opacity = ''; return true; };
  [cliente, nemonico, alternativa, intento].forEach(el => el?.addEventListener('input', validarDuplicado));
  form.addEventListener('submit', e => { e.preventDefault(); const i = identidad(); if (!['ENTEL', 'WOM'].includes(i.cliente) || !i.nemonico || !i.alternativa || !Number.isInteger(i.intento) || i.intento < 1 || !nombre.value.trim() || !plazo?.value || !tipo?.value || !comuna?.value.trim() || !['EQUIPO A', 'EQUIPO B'].includes(normalizar(equipo?.value))) { mostrar('Completa cliente, nemónico, alternativa, intento, nombre, tipo, comuna y plazo objetivo.', 'error'); return; } const monto = document.getElementById('monto'); if (!montoValido(monto?.value ?? '')) { mostrar('El monto a facturar debe ser un número entero positivo, o quedar vacío.', 'error'); monto?.focus(); return; } if (!validarDuplicado()) return; const id = normalizar(codigo?.value) || String(7000 + (Date.now() % 1000)).padStart(4, '0'); const sitio = registrarSitio({ id, nombre: nombre.value.trim(), cliente: i.cliente, nemonico: i.nemonico, alternativa: i.alternativa, intento: i.intento, tipo: tipo.value, comuna: comuna.value.trim(), equipo: equipo.value, plazo: plazo.value, montoFacturar: monto?.value || null }); location.href = urlPara('panel.html', rol, { nuevo: sitio.id }); });
  validarDuplicado();
}
