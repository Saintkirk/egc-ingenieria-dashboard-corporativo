// Modales corporativos accesibles (reemplazan prompt / confirm / alert nativos).
import { esc } from './ui.js';

const EXTENSIONES_EVIDENCIA = {
  fotografias: '.zip',
  croquis: '.pdf',
  informe: '.xlsx',
  plano: '.dwg',
  fotomontaje: '.pdf',
};

const ACCEPT_EVIDENCIA = {
  fotografias: 'image/*,.zip',
  croquis: 'image/*,.pdf',
  informe: '.xlsx,.xls,.csv,.pdf',
  plano: '.dwg,.pdf',
  fotomontaje: 'image/*,.pdf',
};

export function sugerenciaArchivoEvidencia(tipo, sitioId) {
  const ext = EXTENSIONES_EVIDENCIA[tipo] ?? '.pdf';
  return `${tipo}-${sitioId}-v1${ext}`;
}

export function sugerenciaUrlEvidencia(tipo, sitioId) {
  return `https://drive.google.com/drive/folders/egc-${encodeURIComponent(sitioId)}-${encodeURIComponent(tipo)}`;
}

function renderCampoHtml(campo) {
  const id = `egc-modal-${campo.nombre}`;
  const req = campo.requerido ? ' required' : '';
  const reqMarca = campo.requerido ? ' <span class="egc-modal-req" aria-hidden="true">*</span>' : '';
  const ayuda = campo.ayuda ? `<small class="egc-modal-help">${esc(campo.ayuda)}</small>` : '';

  if (campo.tipo === 'textarea') {
    const maxAttr = campo.maxLength ? ` maxlength="${campo.maxLength}"` : '';
    return `
      <div class="egc-modal-field">
        <label for="${id}">${esc(campo.etiqueta)}${reqMarca}</label>
        <textarea id="${id}" name="${esc(campo.nombre)}" class="in egc-modal-textarea" rows="${campo.filas ?? 3}" placeholder="${esc(campo.placeholder ?? '')}"${maxAttr}${req}>${esc(campo.valor ?? '')}</textarea>
        ${campo.maxLength ? `<small class="egc-modal-counter" data-counter-for="${esc(campo.nombre)}">${String(campo.valor ?? '').length}/${campo.maxLength}</small>` : ''}
        ${ayuda}
      </div>`;
  }

  if (campo.tipo === 'select') {
    const opciones = (campo.opciones ?? []).map(op => {
      const val = typeof op === 'string' ? op : op.valor;
      const lbl = typeof op === 'string' ? op : op.etiqueta;
      const sel = val === campo.valor ? ' selected' : '';
      return `<option value="${esc(val)}"${sel}>${esc(lbl)}</option>`;
    }).join('');
    return `
      <div class="egc-modal-field">
        <label for="${id}">${esc(campo.etiqueta)}${reqMarca}</label>
        <select id="${id}" name="${esc(campo.nombre)}" class="in"${req}>${opciones}</select>
        ${ayuda}
      </div>`;
  }

  if (campo.tipo === 'file') {
    return `
      <div class="egc-modal-field">
        <label for="${id}">${esc(campo.etiqueta)}</label>
        <input id="${id}" name="${esc(campo.nombre)}" class="in egc-modal-file" type="file" accept="${esc(campo.accept ?? '')}" data-file-target="${esc(campo.targetField ?? '')}">
        ${ayuda}
      </div>`;
  }

  const maxAttr = campo.maxLength ? ` maxlength="${campo.maxLength}"` : '';
  return `
    <div class="egc-modal-field">
      <label for="${id}">${esc(campo.etiqueta)}${reqMarca}</label>
      <input id="${id}" name="${esc(campo.nombre)}" class="in" type="${esc(campo.tipo ?? 'text')}" value="${esc(campo.valor ?? '')}" placeholder="${esc(campo.placeholder ?? '')}"${maxAttr}${req}>
      ${ayuda}
    </div>`;
}

function montarDialogo({ titulo, subtitulo = '', cuerpoHtml, textoConfirmar = 'Confirmar', textoCancelar = 'Cancelar', variante = 'primario', soloLectura = false }) {
  return new Promise(resolve => {
    const previo = document.activeElement;
    const backdrop = document.createElement('div');
    backdrop.className = 'egc-modal-backdrop';
    backdrop.dataset.egcModal = 'true';

    const btnConfirmClass = variante === 'peligro' ? 'btn egc-btn-danger' : 'btn';
    const accionesHtml = soloLectura
      ? `<button type="button" class="btn" data-modal-cancel>${esc(textoConfirmar || 'Cerrar')}</button>`
      : `<button type="button" class="btn g" data-modal-cancel>${esc(textoCancelar)}</button><button type="submit" class="${btnConfirmClass}" data-modal-confirm>${esc(textoConfirmar)}</button>`;

    backdrop.innerHTML = `
      <div class="egc-modal" role="dialog" aria-modal="true" aria-labelledby="egc-modal-title">
        <header class="egc-modal-head">
          <div>
            <h2 id="egc-modal-title">${esc(titulo)}</h2>
            ${subtitulo ? `<p class="egc-modal-sub">${esc(subtitulo)}</p>` : ''}
          </div>
          <button type="button" class="egc-modal-close" data-modal-cancel aria-label="Cerrar ventana">×</button>
        </header>
        <form class="egc-modal-form" novalidate>
          <div class="egc-modal-body">${cuerpoHtml}</div>
          <p class="egc-modal-error" data-modal-error role="alert" hidden></p>
          <footer class="egc-modal-foot">${accionesHtml}</footer>
        </form>
      </div>`;

    document.body.appendChild(backdrop);

    const cerrar = resultado => {
      document.removeEventListener('keydown', onKeyDown);
      backdrop.remove();
      if (previo && typeof previo.focus === 'function') previo.focus();
      resolve(resultado);
    };

    const onKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        cerrar(null);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    backdrop.addEventListener('click', event => {
      if (event.target === backdrop || event.target.closest('[data-modal-cancel]')) {
        cerrar(null);
      }
    });

    const form = backdrop.querySelector('.egc-modal-form');
    const errorEl = backdrop.querySelector('[data-modal-error]');

    form.querySelectorAll('textarea[maxlength]').forEach(area => {
      const counter = form.querySelector(`[data-counter-for="${CSS.escape(area.name)}"]`);
      if (!counter) return;
      area.addEventListener('input', () => {
        counter.textContent = `${area.value.length}/${area.maxLength}`;
      });
    });

    form.querySelectorAll('input[type="file"][data-file-target]').forEach(fileInput => {
      fileInput.addEventListener('change', () => {
        const file = fileInput.files?.[0];
        const target = form.querySelector(`[name="${CSS.escape(fileInput.dataset.fileTarget)}"]`);
        if (file && target) target.value = file.name;
      });
    });

    form.addEventListener('submit', event => {
      event.preventDefault();
      if (soloLectura) return cerrar({ ok: true });
      const valores = {};
      let primerInvalido = null;
      form.querySelectorAll('input:not([type="file"]), select, textarea').forEach(el => {
        const val = el.value.trim();
        valores[el.name] = val;
        if (el.required && !val && !primerInvalido) primerInvalido = el;
      });
      if (primerInvalido) {
        errorEl.textContent = 'Completa los campos obligatorios antes de continuar.';
        errorEl.hidden = false;
        primerInvalido.focus();
        return;
      }
      cerrar(valores);
    });

    const focoInicial = backdrop.querySelector('textarea, input:not([type="file"]), select, [data-modal-confirm], [data-modal-cancel]');
    focoInicial?.focus();
  });
}

export async function abrirModalConfirmacion({ titulo, mensaje, detalle = '', textoConfirmar = 'Confirmar', textoCancelar = 'Cancelar', variante = 'peligro' }) {
  const cuerpoHtml = `<p class="egc-modal-message">${esc(mensaje)}</p>${detalle ? `<p class="egc-modal-help">${esc(detalle)}</p>` : ''}`;
  const res = await montarDialogo({ titulo, cuerpoHtml, textoConfirmar, textoCancelar, variante });
  return res !== null;
}

export async function abrirModalMotivo({ titulo, subtitulo = '', etiqueta = 'Motivo', placeholder = 'Describe brevemente el motivo…', textoConfirmar = 'Confirmar', maxLength = 200 }) {
  const cuerpoHtml = renderCampoHtml({
    nombre: 'motivo',
    etiqueta,
    tipo: 'textarea',
    placeholder,
    maxLength,
    requerido: true,
    filas: 3,
  });
  const res = await montarDialogo({ titulo, subtitulo, cuerpoHtml, textoConfirmar, variante: 'peligro' });
  return res ? res.motivo : null;
}

export async function abrirModalEvidencia({ tipo, etiquetaTipo, sitio }) {
  const campos = [
    {
      nombre: 'archivoLocal',
      etiqueta: 'Seleccionar archivo desde el equipo (opcional)',
      tipo: 'file',
      accept: ACCEPT_EVIDENCIA[tipo] ?? '',
      targetField: 'nombre',
      ayuda: 'Solo toma el nombre del archivo para registrarlo en el expediente (la demo no sube binarios).',
    },
    {
      nombre: 'nombre',
      etiqueta: 'Nombre del entregable',
      tipo: 'text',
      valor: sugerenciaArchivoEvidencia(tipo, sitio.id),
      requerido: true,
      maxLength: 140,
    },
    {
      nombre: 'url',
      etiqueta: 'Enlace de carpeta / archivo en Google Drive',
      tipo: 'url',
      valor: sugerenciaUrlEvidencia(tipo, sitio.id),
      requerido: true,
      maxLength: 300,
    },
    {
      nombre: 'nota',
      etiqueta: 'Observación breve (opcional)',
      tipo: 'text',
      placeholder: 'Ej.: Versión revisada en terreno',
      maxLength: 160,
    },
  ];
  const res = await montarDialogo({
    titulo: `Registrar ${etiquetaTipo}`,
    subtitulo: `Sitio ${sitio.id} · ${sitio.nombre} (${sitio.cliente} · ${sitio.tipo})`,
    cuerpoHtml: campos.map(renderCampoHtml).join(''),
    textoConfirmar: 'Guardar evidencia',
  });
  return res;
}

export async function abrirModalValidacionRf({ sitio }) {
  const campos = [
    {
      nombre: 'factibilidad',
      etiqueta: 'Factibilidad RF',
      tipo: 'select',
      valor: 'Factible',
      opciones: ['Factible', 'Factible con observaciones', 'Requiere ajuste de altura'],
      requerido: true,
    },
    {
      nombre: 'tecnologia',
      etiqueta: 'Tecnología validada',
      tipo: 'select',
      valor: '4G LTE / 5G NR',
      opciones: ['4G LTE / 5G NR', '4G LTE', '5G NR', '3G / 4G LTE'],
      requerido: true,
    },
    {
      nombre: 'orientacion',
      etiqueta: 'Orientación / Azimut',
      tipo: 'text',
      valor: '0° / 120° / 240°',
      placeholder: 'Ej.: 0° / 120° / 240°',
      requerido: true,
      maxLength: 60,
    },
    {
      nombre: 'observacion',
      etiqueta: 'Notas RF en terreno (opcional)',
      tipo: 'textarea',
      placeholder: 'Línea de vista despejada, altura de torre verificada…',
      maxLength: 200,
      filas: 2,
    },
  ];
  return montarDialogo({
    titulo: 'Registrar visita y validación RF (WOM)',
    subtitulo: `Sitio ${sitio.id} · ${sitio.nombre} — Los sitios WOM requieren registrar los parámetros RF levantados en terreno.`,
    cuerpoHtml: campos.map(renderCampoHtml).join(''),
    textoConfirmar: 'Confirmar visita y validación RF',
  });
}

export async function abrirModalArchivos({ sitio }) {
  const archivos = Array.isArray(sitio?.archivos) ? sitio.archivos : [];
  const cuerpoHtml = archivos.length
    ? `<ul class="egc-modal-files">${archivos.map(a => `
        <li>
          <div>
            <strong>${esc(a.nombre || a.tipo)}</strong>
            <small>Tipo: ${esc(a.tipo)}${a.version ? ` · Versión ${esc(a.version)}` : ''}${a.correccion ? ' · Corrección' : ''} · Registrado por: ${esc(a.registradoPor || 'Equipo')}</small>
            ${a.nota ? `<small>Nota: ${esc(a.nota)}</small>` : ''}
          </div>
          <code class="egc-modal-url">${esc(a.url || `demo://egc/${sitio.id}/${a.tipo}`)}</code>
        </li>`).join('')}</ul>`
    : '<p class="egc-modal-message">Aún no hay archivos registrados en este expediente.</p>';
  await montarDialogo({
    titulo: `Archivos del sitio ${sitio.id} · ${sitio.nombre}`,
    subtitulo: 'Metadatos y enlaces registrados en el expediente operativo.',
    cuerpoHtml,
    textoConfirmar: 'Cerrar',
    soloLectura: true,
  });
}

export async function abrirModalInfo({ titulo, mensaje, detalle = '', textoConfirmar = 'Entendido' }) {
  const cuerpoHtml = `<p class="egc-modal-message">${esc(mensaje)}</p>${detalle ? `<p class="egc-modal-help">${esc(detalle)}</p>` : ''}`;
  await montarDialogo({ titulo, cuerpoHtml, textoConfirmar, soloLectura: true });
}

export async function abrirModalEditarEstado({ estado, fases, roles, etapasPosicion = [], despuesDeActual = '' }) {
  const esBase = !estado.personalizado;
  const campos = [
    {
      nombre: 'nombre',
      etiqueta: 'Nombre del estado',
      tipo: 'text',
      valor: estado.nombre ?? '',
      requerido: true,
      maxLength: 64,
    },
    {
      nombre: 'fase',
      etiqueta: 'Fase de agrupación',
      tipo: 'select',
      valor: estado.fase ?? '',
      opciones: fases.map(f => ({ valor: f.id, etiqueta: f.etiqueta })),
      requerido: true,
    },
    ...(esBase
      ? []
      : [
        {
          nombre: 'despuesDe',
          etiqueta: 'Ubicar después de',
          tipo: 'select',
          valor: despuesDeActual ?? '',
          opciones: etapasPosicion.map(e => ({
            valor: e.id,
            etiqueta: `${String(e.posicion).padStart(2, '0')} · ${e.nombre}`,
          })),
          requerido: true,
        },
        {
          nombre: 'responsableRol',
          etiqueta: 'Rol responsable de avanzar',
          tipo: 'select',
          valor: estado.responsableRol ?? '',
          opciones: Object.entries(roles).map(([valor, etiqueta]) => ({ valor, etiqueta })),
          requerido: true,
        },
      ]),
    {
      nombre: 'subtitulo',
      etiqueta: 'Descripción corta / subtítulo (opcional)',
      tipo: 'text',
      valor: estado.subtitulo ?? '',
      placeholder: 'Texto breve que aparecerá bajo la etapa',
      maxLength: 120,
    },
  ];
  return montarDialogo({
    titulo: `Editar etapa «${estado.nombre}»`,
    subtitulo: esBase
      ? 'Etapa base de la plantilla EGC: puedes ajustar su nombre, fase o subtítulo para adaptarlo a tu operación manteniendo las transiciones activas.'
      : 'Los cambios se reflejan inmediatamente en el flujo, filtros y responsables activos.',
    cuerpoHtml: campos.map(renderCampoHtml).join(''),
    textoConfirmar: 'Guardar cambios',
  });
}
