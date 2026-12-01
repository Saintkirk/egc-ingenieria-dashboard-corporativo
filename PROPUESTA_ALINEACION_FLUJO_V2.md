# Propuesta de alineación del dashboard con el flujo v2

## Conclusión

El dashboard actual funciona como una demo del flujo básico, pero no representa todavía el flujo especificado en `Resumen_Flujo_Dashboard_Ingenieria_v1.docx`. La diferencia principal no está en los estilos: el modelo actual concentra visita, plazo, revisión, archivos y facturación dentro de `sites`, mientras que el documento exige separar esos conceptos y manejar ciclos de corrección, entregas, respuestas del cliente, anulaciones y visitas fallidas.

La recomendación es implementar la alineación en tres capas: primero el modelo persistente y las reglas de transición; después las API y permisos; finalmente las vistas por rol y la importación de correos. No conviene seguir agregando estados sobre la estructura actual sin migrar el modelo, porque se perdería trazabilidad por visita, alternativa, intento y ronda de revisión.

## 1. Diferencias críticas encontradas

| Área | Implementación actual | Requerimiento del documento | Cambio necesario |
|---|---|---|---|
| Estados | 10 estados: Recibido a Facturado | 15 estados, incluyendo Anulado y Visita fallida | Reemplazar la lista de estados y sus transiciones |
| Identidad | `codigoSubtel` único | Cliente + nemónico + alternativa + intento; Subtel no necesariamente único | Separar nemónico, alternativa, cliente e intento; eliminar unicidad incorrecta de Subtel |
| Visita | Campos dentro de `sites` | Entidad `Visita`, con fecha programada, realizada, resultado y validación RF | Crear tabla `visits` relacionada con el sitio |
| Plazo | Texto ingresado o semilla fija | Fecha realizada + 7 días; antes de visitar, proyección desde fecha programada | Calcularlo en backend y guardar fechas ISO |
| Evidencias | Archivos genéricos y transición que crea archivos automáticamente | Fotos, croquis, informe, PN y FM según tipo de visita | Reglas de requisitos por tipo y carga explícita de archivos |
| Revisión | Una revisión simple en `sites.revisionResultado` | Rondas, destino de la observación y responsable de corrección | Crear tabla `reviews` o `reviewRounds` |
| Entrega | Cambio directo a Entregado | Varias entregas y respuesta del cliente | Crear tabla `deliveries` |
| Facturación | Transición sin monto obligatorio | Monto adjudicado; visita fallida según zona | Agregar monto, moneda, tarifa y validación previa |
| Anulación | No existe | Solo antes de asistir, con motivo y estado final | Agregar estado y endpoint de anulación |
| Visita fallida | No existe | Terreno o jefe registra motivo; luego se factura tarifa zonal | Agregar resultado, motivo y transición específica |
| Cliente | No es usuario, pero falta registro de respuesta | Revisor registra respuesta por plataforma o correo | Registrar canal, resultado y comentario de cliente |
| Correo | No existe | V2: lectores por cliente, borradores y confirmación manual | Dejar fuera de V1, pero preparar modelo de importación |

## 2. Estados definitivos

En el código frontend y backend debe existir una única definición compartida de estos estados:

```text
recibido
visita_programada
visitado
evidencias_completas
en_dibujo
plano_listo
en_revision
en_correccion
aprobado_interno
entregado
con_observaciones_cliente
aprobado_cliente
facturado
anulado
visita_fallida
```

Las transiciones mínimas deberían ser:

```text
Recibido -> Visita programada
Recibido -> Anulado
Visita programada -> Visitado
Visita programada -> Visita fallida
Visita programada -> Anulado
Visitado -> Evidencias completas
Visitado -> Visita fallida
Evidencias completas -> En dibujo        solo TSS Nuevo y Survey
Evidencias completas -> En revisión      LVES y Drone
En dibujo -> Plano listo
Plano listo -> En revisión
En revisión -> En corrección
En revisión -> Aprobado interno
En corrección -> Evidencias completas    si corrigen informe o fotos
En corrección -> En dibujo               si corrigen plano
Aprobado interno -> Entregado
Entregado -> Con observaciones cliente
Entregado -> Aprobado cliente
Con observaciones cliente -> En corrección
Aprobado cliente -> Facturado
Visita fallida -> Facturado
```

`Anulado` y `Facturado` deben ser estados finales de solo lectura. `Visita fallida` es final respecto del trabajo técnico, pero permite el paso controlado a `Facturado`.

## 3. Modelo de datos recomendado

### 3.1 `sites`

Conservar `sites` como identidad y datos relativamente estables, pero agregar o reemplazar campos:

```text
id
clienteId o cliente
nemonico
alternativa
intento
codigoSubtel              nullable y no único
nombre
visitaTipo                TSS_NUEVO | SURVEY | LVES | DRONE
semanaAsignacion          W48, W20, etc.
tipoSolucion
comuna
region
zonaChile
latitud
longitud
accesoPendiente
acompananteCliente
montoAdjudicado
moneda
origen                    manual | correo
mensajeOrigenId
creadoPor
estado
motivoAnulacion
motivoVisitaFallida       solo como resumen; el detalle debe vivir en Visita
sitioAnteriorId           para enlazar nuevos intentos
```

La clave lógica vigente debe ser `(cliente, nemonico, alternativa, intento)`. No se debe usar `codigoSubtel` como `unique`, porque el documento indica que puede repetirse.

### 3.2 `visits`

Crear una tabla separada:

```text
id
siteId
teamId o equipo
fechaProgramada
fechaRealizada
resultado              pendiente | realizada | fallida
reprogramada
motivoFalla
validacionRf           solo WOM
factibilidadRf
tecnologiaRf
orientacionRf
plazoCalculado
createdBy
createdAt
updatedAt
```

El plazo se calcula como `fechaRealizada + 7 días`. Mientras no exista fecha realizada, la UI puede mostrar una proyección usando `fechaProgramada + 7 días`, pero debe etiquetarla como proyectada.

### 3.3 Requisitos y archivos

Reemplazar la lista implícita actual por tablas configurables:

```text
fileTypes
- fotos
- croquis
- informe_excel
- plano_pn_dwg
- plano_pn_pdf
- fotomontaje_pdf

visitTypeRequirements
- tipoVisita
- tipoArchivo
- etapa             evidencias | dibujo | revision | entrega
- obligatorio
```

`siteFiles` debe conservar el archivo como registro, pero agregar `mimeType`, `metadata`, `sha256`, `fileId`, `uploadedBy` y una restricción lógica para evitar duplicados incorrectos. No se debe crear un archivo ficticio automáticamente al pulsar una transición; la transición debe comprobar archivos cargados.

Reglas iniciales:

- TSS Nuevo WOM: fotos, croquis, informe, PN DWG, PN PDF y FM PDF.
- Survey Entel: fotos, croquis, informe, PN DWG y PN PDF.
- LVES: fotos, croquis e informe; pasa a revisión sin dibujo.
- Drone: fotos, croquis e informe; pasa a revisión sin dibujo.

### 3.4 Revisiones y entregas

Crear:

```text
reviews
- id
- siteId
- ronda
- revisorId
- resultado             observado | aprobado
- objetoObservado      plano | informe | fotos | minimo
- vuelveA              dibujante | terreno | revisor
- comentario
- fotomontajeFileId
- createdAt

 deliveries
- id
- siteId
- numero
- canal                 plataforma | correo
- enviadaPor
- fechaEnvio
- resultadoCliente     pendiente | aprobado | observado
- comentario
- registradoPor
- createdAt
```

Con esto se puede representar que una observación del plano vuelve al dibujante, una del informe o fotos vuelve al equipo de terreno y una observación mínima queda con el mismo revisor.

### 3.5 Facturación y visita fallida

Agregar:

```text
visitFailureTariffs
- id
- zonaChile
- cliente             opcional si las tarifas difieren
- monto
- vigenteDesde
- vigenteHasta

billing
- id
- siteId
- monto
- tipo                normal | visita_fallida
- estado              pendiente | facturado
- facturadoPor
- fechaFacturacion
- comentario
```

El backend debe rechazar facturación si:

- no hay monto adjudicado para el caso normal;
- el cliente aún no está aprobado cuando corresponda;
- una visita fallida no tiene zona y tarifa aplicable;
- el sitio está anulado.

## 4. API y reglas de backend

La API debe ser la autoridad. Las validaciones que hoy viven en `store.js` deben duplicarse de forma segura en el backend y luego el frontend solo debe presentar las acciones permitidas.

Endpoints recomendados:

```text
POST   /api/sites
POST   /api/sites/import-drafts
POST   /api/sites/:id/confirm
POST   /api/sites/:id/assign-team
POST   /api/sites/:id/schedule-visit
POST   /api/sites/:id/reschedule-visit
POST   /api/sites/:id/visit
POST   /api/sites/:id/visit-failed
POST   /api/sites/:id/files
POST   /api/sites/:id/assign-drafter
POST   /api/sites/:id/submit-review
POST   /api/sites/:id/reviews/:reviewId/resolve
POST   /api/sites/:id/approve-internal
POST   /api/sites/:id/deliveries
POST   /api/sites/:id/client-response
POST   /api/sites/:id/bill
POST   /api/sites/:id/cancel
GET    /api/sites/:id/timeline
GET    /api/sites/:id/allowed-actions
```

Cada endpoint debe usar una transacción para actualizar el sitio, registrar `siteHistory` y crear notificaciones. La autorización debe comprobar usuario, rol, equipo y alcance del sitio en backend; el filtro visual no es suficiente.

El requisito del documento de que un equipo puede tener varias visitas el mismo día debe quedar explícito: no crear un `unique(team, date)` ni advertir ni bloquear esa situación. El panel puede mostrar carga diaria, pero no impedir la asignación.

## 5. Cambios por vista

### Jefe de área

Agregar:

- filtros por cliente, semana, tipo de visita, equipo, estado y zona;
- carga diaria por equipo;
- bandeja de borradores de correo y confirmación manual, cuando se implemente V2;
- asignación de equipo con fecha programada;
- asignación de dibujante solo para TSS Nuevo y Survey;
- monto adjudicado y moneda;
- anulación con motivo;
- facturación bloqueada hasta cumplir requisitos;
- detalle de intentos anteriores y sitio predecesor;
- historial de estados, visitas, revisiones, entregas y facturación.

El mapa debe leer la entidad `visits` y mostrar la fecha de la visita seleccionada, no un campo duplicado en `sites`.

### Terreno y contratista

La vista debe filtrar solo visitas del equipo autenticado y mostrar:

- nemónico y alternativa;
- nombre, comuna, región y coordenadas;
- tipo de solución;
- semana y fecha programada;
- acompañante del cliente;
- acceso pendiente;
- observaciones vigentes;
- botón de visita realizada;
- botón de visita fallida con motivo;
- validación RF solo para visitas WOM;
- carga separada de fotos, croquis e informe Excel.

El contratista debe tener el mismo flujo operativo, pero nunca ver monto, otros equipos ni datos fuera de sus asignaciones.

### Dibujante

Mostrar solo sitios asignados y únicamente en TSS Nuevo o Survey. La pantalla debe exigir:

- acceso a fotos, croquis e informe;
- observaciones dirigidas al dibujante;
- carga de PN en `.dwg` y `.pdf`;
- confirmación de que el PN incluye servidumbre;
- devolución a corrección cuando corresponda.

### Revisor

La bandeja debe incluir sitios en revisión y en corrección, con:

- todos los archivos exigidos para el tipo de visita;
- FM editable solo para TSS Nuevo de WOM;
- selector de objeto observado;
- selector de destino de corrección;
- ronda de revisión visible;
- aprobación interna;
- entrega al cliente;
- registro de respuesta por plataforma o correo;
- bloqueo de entrega si falta el FM obligatorio.

El monto debe ocultarse completamente para este rol, tanto en la UI como en los DTO de endpoints de lectura.

## 6. Importación de correos: dejar preparada para V2

No es necesario bloquear la V1 por el lector de correo. Sí conviene dejar el diseño preparado:

1. Guardar el mensaje recibido y su hash para evitar duplicados.
2. Identificar cliente y elegir parser WOM o parser Entel.
3. Buscar encabezados por nombre, nunca por posición fija.
4. Crear `assignmentDrafts`, no `sites` directamente.
5. Marcar posibles actualizaciones cuando coincide cliente + nemónico + alternativa.
6. Convertir coordenadas DMS a decimal y mostrar el valor original para revisión.
7. Permitir confirmar lote completo o fila por fila.
8. Si el sitio anterior está Anulado o Visita fallida, crear intento siguiente enlazado y no reabrirlo.

## 7. Orden recomendado de implementación

### Fase 1: dominio y persistencia

- Crear enums de estados y tipos de visita.
- Migrar la clave lógica de sitios.
- Crear `visits`, `reviews`, `deliveries`, `billing`, `visitFailureTariffs` y `notifications`.
- Mantener una vista DTO compatible temporalmente para no romper el frontend actual.
- Migrar los cinco sitios de demo.

### Fase 2: máquina de estados y API

- Implementar un servicio único `StateTransitionService`.
- Validar rol, alcance, requisitos y estado anterior en backend.
- Registrar historial para cada transición.
- Implementar visita realizada, visita fallida, anulación, correcciones, entregas y facturación.
- Eliminar la creación automática de archivos ficticios en las acciones.

### Fase 3: vistas por rol

- Rehacer el detalle como ficha operativa completa.
- Separar formulario de visita y carga de evidencias.
- Agregar bandeja de revisión por rondas.
- Agregar entregas y respuesta del cliente.
- Agregar monto y facturación únicamente al Jefe.
- Agregar carga diaria sin bloquear fechas repetidas.

### Fase 4: correo y notificaciones

- Parsers por cliente y plantillas.
- Borradores confirmables.
- Detección de actualizaciones e intentos.
- Notificaciones por cambio de responsable, observación, vencimiento y respuesta del cliente.

## 8. Criterios de aceptación recomendados

Antes de declarar alineado el flujo, deberían pasar estos escenarios:

1. Crear un sitio WOM TSS Nuevo con alternativa, semana, coordenadas DMS convertidas y monto.
2. Asignar dos visitas del mismo equipo en el mismo día sin bloqueo.
3. Registrar visita WOM con validación de factibilidad, tecnología y orientación.
4. Impedir avanzar sin fotos, croquis e informe.
5. Enviar TSS Nuevo a dibujo y exigir PN DWG/PDF antes de revisión.
6. Exigir FM para TSS Nuevo WOM y no exigirlo para Survey.
7. Devolver una observación de plano al dibujante y una de informe al terreno.
8. Registrar dos rondas de revisión sin sobrescribir la primera.
9. Entregar, registrar observación del cliente, volver a corrección y entregar nuevamente.
10. Anular antes de asistir con motivo y comprobar que no se pueda facturar.
11. Registrar visita fallida con motivo, calcular tarifa por zona y permitir solo la facturación correspondiente.
12. Verificar que el revisor no reciba el monto en ningún endpoint ni vista.
13. Confirmar que una actualización de correo no reabra un sitio Anulado o Visita fallida.
14. Comprobar que el plazo proyectado y el plazo definitivo se calculen automáticamente con siete días.

## Recomendación final

Para la siguiente iteración priorizaría Fase 1 y Fase 2 antes de más trabajo visual. El mapa, el clima y los calendarios pueden conservarse, pero deben consumir `visits.fechaProgramada` y el nuevo DTO del sitio. La primera entrega alineada con la rúbrica debería cubrir manualmente todo el flujo hasta facturación, incluidos los cuatro tipos de visita, los 15 estados, permisos por rol, entregables condicionados, observaciones por destino, anulación y visita fallida. La lectura de correo, alertas y notificaciones puede quedar como V2, tal como permite el propio documento.
