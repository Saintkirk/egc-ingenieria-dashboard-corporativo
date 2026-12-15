import { describe, expect, it } from 'vitest';
import {
  CLAVE_NOTIF_LEIDAS,
  generarNotificacionesRol,
  guardarLeidas,
  obtenerLeidas,
  renderCentroNotificacionesHtml,
} from './notifications.js';
import { ACTORES } from './store.js';

function crearStorageMemoria() {
  const mapa = new Map();
  return {
    getItem: key => (mapa.has(key) ? mapa.get(key) : null),
    setItem: (key, val) => { mapa.set(key, String(val)); },
    removeItem: key => { mapa.delete(key); },
  };
}

const SITIOS_PRUEBA = [
  {
    id: '0412',
    nombre: 'Cerro Alegre',
    cliente: 'WOM',
    tipo: 'TSS Nuevo',
    comuna: 'Valparaíso',
    equipo: 'Equipo A',
    responsable: 'Jefe de área',
    dibujante: null,
    plazo: '10-12-2026',
    estado: 14,
    atraso: false,
    motivoVisitaFallida: 'Sin autorización de ingreso',
    visitaFallidaRegistradaEn: Date.parse('2026-12-15T10:00:00.000Z'),
  },
  {
    id: '0388',
    nombre: 'Lomas Norte',
    cliente: 'Entel',
    tipo: 'Survey',
    comuna: 'Quilicura',
    equipo: 'Equipo A',
    responsable: 'Revisor',
    dibujante: ACTORES.dibujante,
    plazo: '11-12-2026',
    estado: 6,
    atraso: true,
  },
  {
    id: '0431',
    nombre: 'Valle Sur',
    cliente: 'Entel',
    tipo: 'TSS Nuevo',
    comuna: 'Maipú',
    equipo: 'Equipo B',
    responsable: 'Dibujante',
    dibujante: ACTORES.dibujante,
    plazo: '18-12-2026',
    estado: 4,
    atraso: false,
  },
  {
    id: '0377',
    nombre: 'Pampa Alta',
    cliente: 'WOM',
    tipo: 'TSS',
    comuna: 'Calama',
    equipo: 'Equipo B',
    responsable: 'Equipo B',
    dibujante: null,
    plazo: '12-12-2026',
    estado: 2,
    atraso: true,
  },
  {
    id: '0420',
    nombre: 'Santa Rosa',
    cliente: 'Entel',
    tipo: 'TSS Nuevo',
    comuna: 'La Granja',
    equipo: 'Equipo A',
    responsable: 'Jefe de área',
    dibujante: ACTORES.dibujante,
    plazo: '20-12-2026',
    estado: 11,
    atraso: false,
  },
  {
    id: '0450',
    nombre: 'Los Robles',
    cliente: 'Entel',
    tipo: 'Survey',
    comuna: 'Rancagua',
    equipo: 'Equipo A',
    responsable: 'Dibujante',
    dibujante: ACTORES.dibujante,
    plazo: '22-12-2026',
    estado: 7,
    observacionDestino: 'dibujante',
    observacion: 'Corregir cota en plano PN',
    atraso: false,
  },
];

describe('Centro de notificaciones por rol', () => {
  it('genera alertas priorizadas para Jefe de área (visita fallida, atrasos y facturación)', () => {
    const ahora = Date.parse('2026-12-15T10:20:00.000Z');
    const items = generarNotificacionesRol('jefe', SITIOS_PRUEBA, { ahora });

    expect(items.some(i => i.tipo === 'visita_fallida' && i.sitioId === '0412')).toBe(true);
    expect(items.some(i => i.tipo === 'atraso' && i.sitioId === '0388')).toBe(true);
    expect(items.some(i => i.tipo === 'listo_facturar' && i.sitioId === '0420')).toBe(true);
    // Severidades ordenadas: alta antes que media
    const idxAlta = items.findIndex(i => i.severidad === 'alta');
    const idxMedia = items.findIndex(i => i.severidad === 'media');
    expect(idxAlta).toBeGreaterThanOrEqual(0);
    expect(idxMedia).toBeGreaterThan(idxAlta);
    expect(items.find(i => i.tipo === 'visita_fallida').detalle).toContain('40 min');
  });

  it('filtra notificaciones del Revisor solo hacia bandeja de revisión y entregas', () => {
    const items = generarNotificacionesRol('revisor', SITIOS_PRUEBA);
    expect(items).toHaveLength(1);
    expect(items[0].tipo).toBe('en_revision');
    expect(items[0].sitioId).toBe('0388');
    expect(items[0].href).toContain('revisor.html');
  });

  it('aisla alertas de Terreno según la cuadrilla activa (Equipo A vs Equipo B)', () => {
    const ahora = Date.parse('2026-12-15T10:15:00.000Z');
    const alertasA = generarNotificacionesRol('terreno', SITIOS_PRUEBA, { ahora, equipoTerreno: 'Equipo A' });
    const alertasB = generarNotificacionesRol('terreno', SITIOS_PRUEBA, { ahora, equipoTerreno: 'Equipo B' });

    expect(alertasA.some(i => i.tipo === 'ventana_fallida' && i.sitioId === '0412')).toBe(true);
    expect(alertasA.some(i => i.sitioId === '0377')).toBe(false);

    expect(alertasB.some(i => i.tipo === 'atraso_terreno' && i.sitioId === '0377')).toBe(true);
    expect(alertasB.some(i => i.sitioId === '0412')).toBe(false);
  });

  it('notifica al Dibujante tanto correcciones urgentes como planos PN pendientes', () => {
    const items = generarNotificacionesRol('dibujante', SITIOS_PRUEBA);
    expect(items).toHaveLength(2);
    expect(items[0].tipo).toBe('correccion_plano');
    expect(items[0].severidad).toBe('alta');
    expect(items[1].tipo).toBe('plano_pendiente');
    expect(items[1].severidad).toBe('media');
  });

  it('persiste lectura en storage y actualiza el badge de no leídas', () => {
    const storage = crearStorageMemoria();
    const ahora = Date.parse('2026-12-15T10:20:00.000Z');
    const items = generarNotificacionesRol('dibujante', SITIOS_PRUEBA, { ahora });

    const htmlInicial = renderCentroNotificacionesHtml('dibujante', SITIOS_PRUEBA, { storage, ahora });
    expect(htmlInicial).toContain('data-notif-badge>2</span>');
    expect(htmlInicial).toContain('Marcar leídas');

    guardarLeidas(new Set(items.map(i => i.id)), storage);
    expect(obtenerLeidas(storage).size).toBe(2);
    expect(storage.getItem(CLAVE_NOTIF_LEIDAS)).toContain('dibujante:correccion_plano:0450:7');

    const htmlLeido = renderCentroNotificacionesHtml('dibujante', SITIOS_PRUEBA, { storage, ahora });
    expect(htmlLeido).not.toContain('data-notif-badge');
    expect(htmlLeido).toContain('Al día');
    expect(htmlLeido).toContain('is-read');
  });
});
