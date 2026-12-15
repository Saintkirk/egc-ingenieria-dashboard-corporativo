import { listarSitios, listarEstados, reagendarSitioLocal, esVisitaFallida } from './store.js';
import { esc, chip, mostrarAviso } from './ui.js';
const LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const LEAFLET_JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
let mapa; let capa; let seleccionado; let marcadorSeleccionado;
const cargarLeaflet = () => new Promise((resolve, reject) => { if (window.L) return resolve(window.L); if (!document.querySelector(`script[src="${LEAFLET_JS}"]`)) { const script = document.createElement('script'); script.src = LEAFLET_JS; script.onload = () => resolve(window.L); script.onerror = reject; document.head.append(script); } else document.querySelector(`script[src="${LEAFLET_JS}"]`).addEventListener('load', () => resolve(window.L), { once: true }); });
const fechaISO = date => { const offset = date.getTimezoneOffset() * 60000; return new Date(date.getTime() - offset).toISOString().slice(0, 10); };
const hoyISO = () => fechaISO(new Date());
const fechaLegible = value => value ? new Intl.DateTimeFormat('es-CL', { day: '2-digit', month: 'short' }).format(new Date(`${value}T12:00:00`)) : 'Sin programar';
const fechaCorta = value => new Intl.DateTimeFormat('es-CL', { weekday: 'short', day: '2-digit', month: 'short' }).format(new Date(`${value}T12:00:00`));
const wmo = code => ({ 0: 'Despejado', 1: 'Principalmente despejado', 2: 'Parcialmente nublado', 3: 'Nublado', 45: 'Niebla', 48: 'Niebla', 51: 'Llovizna', 53: 'Llovizna', 55: 'Llovizna intensa', 61: 'Lluvia', 63: 'Lluvia', 65: 'Lluvia intensa', 71: 'Nieve', 80: 'Chubascos', 81: 'Chubascos', 82: 'Chubascos intensos', 95: 'Tormenta', 96: 'Tormenta', 99: 'Tormenta' }[code] ?? 'Condición variable');
const aptitud = (probabilidad = 0, code = 0, viento = 0) => { const lluvia = [51, 53, 55, 61, 63, 65, 71, 80, 81, 82, 95, 96, 99].includes(code); const niebla = [45, 48].includes(code); if (lluvia || probabilidad >= 55 || viento >= 45) return { clase: 'weather-bad', label: 'No recomendable', texto: 'Reagendar: lluvia, nieve, tormenta o viento elevado.' }; if (niebla) return { clase: 'weather-warn', label: 'Precaución por niebla', texto: '0% de lluvia, pero la visibilidad reducida requiere validar seguridad antes de movilizar.' }; if (probabilidad >= 30 || [2, 3].includes(code) || viento >= 30) return { clase: 'weather-warn', label: 'Precaución', texto: 'Revisar nubosidad, viento y condiciones antes de movilizar al equipo.' }; return { clase: 'weather-good', label: 'Óptimo', texto: 'Condiciones favorables para visita en terreno.' }; };
const metaEstado = estado => listarEstados().find(item => item.index === Number(estado));
const colorEstado = estado => ({ planificacion: 'status-1', terreno: 'status-3', produccion: 'status-5', revision: 'status-7', cierre: 'status-9', excepciones: 'status-10' }[metaEstado(estado)?.fase] ?? 'status-1');
const colorPunto = estado => ({ planificacion: '#7695cf', terreno: '#3d9b89', produccion: '#d18b42', revision: '#7657aa', cierre: '#277653', excepciones: '#b42318' }[metaEstado(estado)?.fase] ?? '#0c1c8c');
async function pronosticoVentana(site) { if (!site.latitud || !site.longitud) throw new Error('El sitio no tiene coordenadas registradas.'); const params = new URLSearchParams({ latitude: site.latitud, longitude: site.longitud, daily: 'weather_code,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,temperature_2m_max,temperature_2m_min', timezone: 'America/Santiago', forecast_days: '16' }); const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`); if (!response.ok) throw new Error('No fue posible consultar el pronóstico.'); const data = await response.json(); const days = data.daily?.time?.map((date, i) => ({ fecha: date, code: data.daily.weather_code[i], probabilidad: data.daily.precipitation_probability_max[i], lluvia: data.daily.precipitation_sum[i], viento: data.daily.wind_speed_10m_max[i], max: data.daily.temperature_2m_max[i], min: data.daily.temperature_2m_min[i] })).filter(day => day.fecha >= hoyISO()).slice(0, 10) ?? []; if (!days.length) throw new Error('No hay días futuros disponibles en el pronóstico.'); return days; }
const markerHtml = site => `<span class="geo-marker ${colorEstado(site.estado)}" aria-label="${esc(site.id)}"></span>`;
const detalleBase = site => `<div class="geo-detail"><div class="geo-detail-head"><div><strong>${esc(site.id)} · ${esc(site.nombre)}</strong><small>${esc(site.comuna)}</small></div>${chip(site.estado, { atraso: site.atraso, visitaFallida: esVisitaFallida(site) })}</div><div class="geo-facts"><span><b>Coordenadas</b>${Number(site.latitud).toFixed(5)}, ${Number(site.longitud).toFixed(5)}</span><span><b>Elevación</b>${site.elevacion ?? '—'} m s. n. m.</span><span><b>Visita agendada</b>${fechaLegible(site.visitaProgramada)}</span></div><div class="geo-weather" data-weather><span class="weather-loading">Consultando próximos 10 días…</span></div><label class="geo-date-label" for="geo-reschedule-date">Nueva fecha de visita</label><div class="geo-reschedule-form"><input class="in geo-date" id="geo-reschedule-date" type="date" value="${esc(site.visitaProgramada || '')}" min="${hoyISO()}" aria-label="Nueva fecha de visita"><button class="btn g geo-reschedule" type="button">Reagendar visita</button></div></div>`;
const forecastListHtml = (days, selected) => `
  <div class="forecast-heading"><b>Próximos días disponibles</b><small>Selecciona una fecha para evaluar y reagendar.</small></div>
  <div class="forecast-list">${days.map(day => {
    const dayStatus = aptitud(day.probabilidad, day.code, day.viento);
    return `<button type="button" class="forecast-day ${dayStatus.clase}${day.fecha === selected ? ' is-selected' : ''}" data-forecast-date="${day.fecha}"><strong>${esc(fechaCorta(day.fecha))}</strong><span>${esc(wmo(day.code))}</span><small>${day.probabilidad ?? 0}% lluvia · ${day.min}°–${day.max}°</small><em>${dayStatus.label}</em></button>`;
  }).join('')}</div>`;

export function renderWeatherPanelHtml(days, selected) {
  const chosen = days.find(day => day.fecha === selected);
  if (!chosen) {
    const inicio = fechaLegible(days[0]?.fecha);
    const fin = fechaLegible(days.at(-1)?.fecha);
    return `<div class="weather-status weather-warn"><strong>Fecha fuera de pronóstico</strong><span>Usa una fecha entre ${esc(inicio)} y ${esc(fin)} o selecciona un día disponible abajo.</span><button type="button" class="btn g mt-1" data-reset-forecast-date>Restablecer fecha válida</button></div>${forecastListHtml(days, '')}`;
  }
  const status = aptitud(chosen.probabilidad, chosen.code, chosen.viento);
  return `<div class="weather-status ${status.clase}"><strong>${status.label}</strong><span>${esc(status.texto)} Seleccionado: ${esc(fechaLegible(chosen.fecha))}.</span></div><div class="weather-grid"><span><b>${wmo(chosen.code)}</b>Condición</span><span><b>${chosen.probabilidad ?? 0}%</b>Prob. lluvia</span><span><b>${chosen.min}° / ${chosen.max}°</b>Temperatura</span><span><b>${chosen.viento} km/h</b>Viento máximo</span></div>${forecastListHtml(days, chosen.fecha)}`;
}

async function seleccionar(site, panel, marker) {
  seleccionado = site;
  marcadorSeleccionado?.setStyle({ radius: 8, weight: 3 });
  marcadorSeleccionado = marker;
  marker?.setStyle({ radius: 11, weight: 5 });
  panel.innerHTML = detalleBase(site);
  const weatherEl = panel.querySelector('[data-weather]');
  try {
    const days = await pronosticoVentana(site);
    let selected = days.some(day => day.fecha === site.visitaProgramada) ? site.visitaProgramada : days[0].fecha;
    let lastValid = selected;
    const input = panel.querySelector('.geo-date');
    const confirmButton = panel.querySelector('.geo-reschedule');
    const render = (syncInput = true) => {
      const valido = days.some(day => day.fecha === selected);
      if (valido) lastValid = selected;
      weatherEl.innerHTML = renderWeatherPanelHtml(days, selected);
      if (syncInput && valido) input.value = selected;
      input.min = days[0].fecha;
      input.max = days.at(-1).fecha;
      confirmButton.disabled = !valido;
      confirmButton.textContent = valido ? 'Confirmar reagendamiento' : 'Selecciona una fecha válida';
      weatherEl.querySelectorAll('[data-forecast-date]').forEach(button => button.addEventListener('click', () => {
        selected = button.dataset.forecastDate;
        render(true);
      }));
      weatherEl.querySelector('[data-reset-forecast-date]')?.addEventListener('click', () => {
        selected = lastValid || days[0].fecha;
        render(true);
      });
    };
    render(true);
    const onDateEdit = () => {
      if (!input.value) return;
      selected = input.value;
      render(false);
    };
    input.addEventListener('keydown', event => {
      if (['Tab', 'Escape'].includes(event.key)) return;
      event.preventDefault();
      if (['Enter', ' ', 'ArrowDown'].includes(event.key)) {
        try { input.showPicker?.(); } catch { /* navegador sin showPicker */ }
      }
    });
    input.addEventListener('click', () => {
      try { input.showPicker?.(); } catch { /* navegador sin showPicker */ }
    });
    input.addEventListener('input', onDateEdit);
    input.addEventListener('change', onDateEdit);
    input.addEventListener('blur', () => {
      if (!input.value || !input.validity.valid || !days.some(day => day.fecha === input.value)) {
        selected = lastValid || days[0].fecha;
        render(true);
      }
    });
    confirmButton?.addEventListener('click', async () => {
      const nueva = input.value || selected;
      if (!days.some(day => day.fecha === nueva)) return mostrarAviso({ titulo: 'Fecha fuera de ventana climática', texto: 'Elige una fecha visible en el pronóstico de 10 días antes de reagendar.', tipo: 'error' });
      let persistencia = 'local';
      try {
        const response = await fetch(`/api/demo/sites/${encodeURIComponent(site.id)}/reschedule`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fecha: nueva }) });
        const result = await response.json();
        if (response.ok && result.ok) { Object.assign(site, result.sitio); persistencia = 'servidor'; }
        else Object.assign(site, reagendarSitioLocal(site.id, nueva));
      } catch {
        Object.assign(site, reagendarSitioLocal(site.id, nueva));
      }
      mostrarAviso({ titulo: `Visita reagendada · Sitio ${site.id}`, texto: `Nueva fecha confirmada: <b>${esc(fechaLegible(nueva))}</b>`, detalle: persistencia === 'servidor' ? 'Persistida en el servidor.' : 'Guardada localmente en esta demo.' });
      await seleccionar(site, panel, marker);
    });
  } catch (error) {
    weatherEl.innerHTML = `<div class="weather-status weather-warn"><strong>Pronóstico no disponible</strong><span>${esc(error.message)} Puedes volver a intentar cuando haya conexión.</span></div>`;
  }
}
export async function initMapFlow() { const el = document.getElementById('sites-map'); const panel = document.getElementById('geo-detail-panel'); const siteList = document.getElementById('geo-site-list'); if (!el || !panel) return; const sites = listarSitios().filter(site => Number.isFinite(Number(site.latitud)) && Number.isFinite(Number(site.longitud)) && Number(site.latitud) !== 0); if (!sites.length) { el.innerHTML = '<div class="map-empty">No hay sitios con coordenadas registradas.</div>'; return; } try { const L = await cargarLeaflet(); mapa = L.map(el, { scrollWheelZoom: false }).setView([-33.2, -70.75], 7); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(mapa); capa = L.featureGroup().addTo(mapa); const markers = new Map(); const posicionVisual = site => { const cercanos = sites.filter(other => Math.abs(Number(other.latitud) - Number(site.latitud)) < .22 && Math.abs(Number(other.longitud) - Number(site.longitud)) < .25); if (cercanos.length < 2) return [site.latitud, site.longitud]; const index = cercanos.findIndex(other => other.id === site.id); const angulo = (Math.PI * 2 * index) / cercanos.length; return [Number(site.latitud) + Math.sin(angulo) * .035, Number(site.longitud) + Math.cos(angulo) * .045]; }; sites.forEach(site => { const marker = L.circleMarker(posicionVisual(site), { radius: 8, color: '#fff', weight: 3, fillColor: colorPunto(site.estado), fillOpacity: 1, bubblingMouseEvents: false }).addTo(capa); marker.bindTooltip(`${site.id} · ${site.nombre}`, { direction: 'top', offset: [0, -8] }); marker.on('click', () => seleccionar(site, panel, marker)); markers.set(site.id, marker); }); if (siteList) { siteList.innerHTML = `<div class="geo-site-list-head"><b>${sites.length} sitios con ubicación</b><small>Selecciona un sitio para enfocarlo en el mapa.</small></div><div class="geo-site-list-items">${sites.map(site => `<button type="button" class="geo-site-item" data-site-id="${esc(site.id)}"><span class="geo-site-dot ${colorEstado(site.estado)}"></span><span><b>${esc(site.id)} · ${esc(site.nombre)}</b><small>${esc(site.comuna)}</small></span></button>`).join('')}</div>`; siteList.querySelectorAll('[data-site-id]').forEach(button => button.addEventListener('click', () => { const marker = markers.get(button.dataset.siteId); const site = sites.find(item => item.id === button.dataset.siteId); if (marker && site) { mapa.setView(marker.getLatLng(), Math.max(mapa.getZoom(), 8)); seleccionar(site, panel, marker); } })); } mapa.fitBounds(capa.getBounds().pad(0.18)); seleccionar(sites[0], panel, markers.get(sites[0].id)); } catch { el.innerHTML = '<div class="map-empty">No fue posible cargar el mapa. Revisa la conexión y vuelve a intentar.</div>'; } }
