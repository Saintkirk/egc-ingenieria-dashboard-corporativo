# EGC Ingeniería · Panel de sitios

React / Express / tRPC / Drizzle starter, adapted from the Sandbox web-db-user template.

- `pnpm dev`: development server; honors `PORT` (default 3000).
- `pnpm build` / `pnpm start`: build and serve `dist/index.js` and `dist/public/`.
- `pnpm db:migrate`: apply checked-in migrations. `pnpm db:push`: generate and apply new schema changes.
- `pnpm check` / `pnpm test`: types and application tests.

Start with the Webdev skill's default-template guide. Platform login, storage, payments and service contracts live in its shared references; read the relevant capability before extending its helper.

`server/_core/publicConfig.ts` exposes only named public runtime values. Private keys stay server-side. The platform serves managed `/manus-storage/` assets; the application does not register a second proxy.

Platform configuration is readable and editable through `webdev.config`. Default settings are initial settings, not enforced constraints. The agent may modify the files, commands and configuration or follow the flexible guide for another stack.

## Demo funcional persistente EGC

La demo funcional usa el servidor Express + Drizzle sobre la base MySQL-compatible administrada del proyecto. Al consultar `/api/demo/snapshot` se crea un seed idempotente con sitios ficticios como `0388 · Lomas Norte`, `0431 · Valle Sur` y `0420 · Santa Rosa`. Los registros de fotografías, croquis, informe y plano se almacenan como metadatos ficticios en `siteFiles`; no se requiere Google Drive ni acceso a carpetas externas.

El flujo v2 validado usa 15 estados: `Recibido`, `Visita programada`, `Visitado`, `Evidencias completas`, `En dibujo`, `Plano listo`, `En revisión`, `En corrección`, `Aprobado interno`, `Entregado`, `Con observaciones del cliente`, `Aprobado por el cliente`, `Facturado`, `Anulado` y `Visita fallida`. Las transiciones se validan en servidor según estado, rol, pertenencia del sitio, tipo de visita y evidencias requeridas. Una observación del revisor pasa a `En corrección` con destino explícito y luego retorna a `En revisión`. Los tipos de visita válidos son `TSS Nuevo`, `Survey`, `LVES` y `Drone`. La API `/api/demo` es un modo demostrativo público para la interfaz estática; antes de producción debe conectarse a autenticación real y endurecerse el control de acceso.

## Arquitectura implementada frente al informe

El informe propone conceptualmente una separación de frontend Next.js, backend Django y servicios especializados. Este repositorio no reemplaza su stack real: implementa la misma separación de responsabilidades sobre React/Vite en el frontend, Express en el backend, Drizzle ORM y una base MySQL-compatible. El frontend conserva el espejo estático `client/js/store.js` para GitHub Pages, mientras que las reglas del flujo se centralizan en `shared/workflow.ts` y `server/workflow-service.ts`.

El modelo separa `sites` de `visits`, `reviews`, `deliveries`, `billing`, `visitFailureTariffs`, `fileTypes` y `visitTypeRequirements`. La identidad lógica del sitio se compone de cliente, nemónico, alternativa e intento; `codigoSubtel` se mantiene como referencia operacional y no como identidad única. Las evidencias se guardan como metadatos en `siteFiles`, por lo que el prototipo funciona con datos ficticios persistentes sin depender de Google Drive.

La API estructurada bajo `/api/sites/:code` expone acciones permitidas, timeline, programación/reagendamiento y cierre de visitas, entregas, respuesta del cliente y facturación. Las operaciones sensibles comprueban estado, rol, requisitos, comentarios obligatorios y monto antes de persistir. El plazo se calcula desde la fecha realizada más siete días; una visita futura puede mostrar esa fecha como proyección.

Comandos principales: `pnpm db:migrate`, `pnpm dev`, `pnpm check`, `pnpm test`, `pnpm build` y `GITHUB_ACTIONS=true pnpm build:static`. La suite actual incluye pruebas de autenticación/plataforma y pruebas de contrato del flujo v2; se ejecuta con `pnpm test` y debe repetirse después de cada cambio de estados o requisitos.

## Mapa operativo y clima

El Panel de sitios incorpora un mapa Leaflet con puntos geolocalizados por antena. El color del punto representa el tramo de avance del sitio. Al seleccionar un punto se muestran coordenadas, elevación, fecha programada y una ficha climatológica para esa fecha. La recomendación considera código meteorológico WMO, probabilidad de precipitación y viento máximo; si las condiciones no son convenientes, el jefe puede reagendar la visita desde la misma ficha y la nueva fecha queda registrada en `sites.visitaProgramada` y `siteHistory`.

El mapa base usa OpenStreetMap con atribución visible y el pronóstico diario usa Open-Meteo sin clave para esta demo. Para operación productiva deberán revisarse las políticas y límites de los proveedores, además de definir umbrales de seguridad aprobados por prevención de riesgos.
