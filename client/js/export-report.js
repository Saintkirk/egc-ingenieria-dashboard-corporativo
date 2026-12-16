// Exportación de reporte operativo (CSV compatible con Excel y vista imprimible PDF).
import { ESTADOS, obtenerEstado, obtenerEstadoOperativo, requisitosSitio } from './store.js';
import { montoReferenciaSitio } from './analytics.js';

const BOM_UTF8 = '\uFEFF';
const SEPARADOR_EXCEL = ';';

const sanearTextoCsv = valor => {
  const texto = String(valor ?? '').replace(/\r?\n/g, ' ').trim();
  const protegido = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
  return `"${protegido.replaceAll('"', '""')}"`;
};

const numeroCsv = valor => {
  const num = Number(valor);
  return Number.isFinite(num) ? String(Math.round(num)) : '0';
};

export function nombreArchivoReporteCsv(fecha = new Date()) {
  const yyyy = String(fecha.getFullYear()).padStart(4, '0');
  const mm = String(fecha.getMonth() + 1).padStart(2, '0');
  const dd = String(fecha.getDate()).padStart(2, '0');
  return `egc-reporte-sitios-${yyyy}-${mm}-${dd}.csv`;
}

export function generarCsvReporte(sitios = [], { rol = 'jefe' } = {}) {
  const incluirMontos = rol === 'jefe';
  const encabezados = [
    'Código',
    'Nemónico',
    'Alternativa',
    'Intento',
    'Sitio',
    'Cliente',
    'Tipo de visita',
    'Comuna / Región',
    'Estado',
    'Responsable actual',
    'Cuadrilla asignada',
    'Dibujante',
    'Requisitos completos',
    'Visita programada',
    'Plazo',
    'Atraso',
    ...(incluirMontos ? ['Monto referencia (CLP)', 'Monto facturado (CLP)'] : []),
  ];

  const filas = (Array.isArray(sitios) ? sitios : []).map(sitio => {
    const metaEstado = obtenerEstado(Number(sitio.estado));
    const nombreEstado = metaEstado?.nombre ?? ESTADOS[Number(sitio.estado)] ?? 'Estado desconocido';
    const req = requisitosSitio(sitio);
    const reqValores = Object.values(req);
    const reqTexto = `${reqValores.filter(Boolean).length}/${reqValores.length}`;
    const estadoBase = obtenerEstadoOperativo(sitio);
    const montoFacturado = estadoBase === 12
      ? Number(sitio.facturacion?.monto ?? sitio.montoFacturar ?? montoReferenciaSitio(sitio))
      : 0;
    const montoReferencia = estadoBase === 13 ? 0 : montoReferenciaSitio(sitio);

    const columnas = [
      sanearTextoCsv(sitio.id),
      sanearTextoCsv(sitio.nemonico || sitio.id),
      sanearTextoCsv(sitio.alternativa || 'A'),
      numeroCsv(sitio.intento || 1),
      sanearTextoCsv(sitio.nombre),
      sanearTextoCsv(sitio.cliente),
      sanearTextoCsv(sitio.tipo),
      sanearTextoCsv(sitio.comuna),
      sanearTextoCsv(nombreEstado),
      sanearTextoCsv(sitio.responsable),
      sanearTextoCsv(sitio.equipo),
      sanearTextoCsv(sitio.dibujante || 'Sin asignar'),
      sanearTextoCsv(reqTexto),
      sanearTextoCsv(sitio.visitaProgramada || ''),
      sanearTextoCsv(sitio.plazo || ''),
      sanearTextoCsv(sitio.atraso ? 'Sí' : 'No'),
      ...(incluirMontos ? [numeroCsv(montoReferencia), numeroCsv(montoFacturado)] : []),
    ];
    return columnas.join(SEPARADOR_EXCEL);
  });

  return `${BOM_UTF8}${encabezados.map(sanearTextoCsv).join(SEPARADOR_EXCEL)}\r\n${filas.join('\r\n')}`;
}

export function descargarCsvReporte(sitios, { rol = 'jefe', fecha = new Date() } = {}) {
  const contenido = generarCsvReporte(sitios, { rol });
  const archivo = nombreArchivoReporteCsv(fecha);
  const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = archivo;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { archivo, cantidad: sitios.length };
}
