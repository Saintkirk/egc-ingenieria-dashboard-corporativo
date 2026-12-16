# EGC Ingeniería · Dashboard corporativo

Dashboard operativo para sitios y planos de EGC Ingeniería. La aplicación implementa el flujo de trabajo con datos ficticios persistidos en MySQL-compatible y mantiene una demo estática compatible con GitHub Pages.

## Requisitos

- Node.js 22 o superior.
- pnpm 10.18.0.
- MySQL 8 o una base MySQL-compatible.
- `DATABASE_URL` configurada en el entorno.

Copia `.env.example` como `.env` y reemplaza solo los valores de tu entorno. No subas `.env` ni secretos al repositorio.

## Ejecutar localmente

```bash
pnpm install
pnpm db:migrate
pnpm dev
```

La aplicación queda disponible en `http://localhost:3000`. Para la demo estática usa `pnpm dev:static`. El build de GitHub Pages se genera con `GITHUB_ACTIONS=true pnpm build:static`.

## Base de datos normalizada y esquema dual

La migración `drizzle/0005_petite_tomas.sql` crea las 14 entidades del diccionario TIHV43: `cliente`, `usuario`, `equipo`, `miembro_equipo`, `tarifa_visita_fallida`, `sitio`, `visita`, `archivo_drive`, `requisito_entregable`, `asignacion_dibujo`, `revision`, `entrega`, `historial_estado` y `notificacion`. La migración `drizzle/0006_amazing_timeslip.sql` añade el índice operativo de `semana` en `visita`.

`sitio` usa la identidad única `(cliente_id, nemonico, alternativa, intento)`. `codigo_subtel` es opcional y no único. La regla de negocio permite ese código solo para WOM. Las tablas de negocio usan `ON DELETE RESTRICT`; `miembro_equipo` usa `CASCADE` en sus dos relaciones. Los índices cubren `estado`, `plazo`, `cliente_id` y `semana`. La combinación `(sitio_id, file_id)` es única en `archivo_drive`.

### Convivencia de esquemas (transición demo → producción)

| Capa | Tablas / Persistencia | Uso actual |
|---|---|---|
| **Modo demo estático (GitHub Pages / local sin BD)** | `localStorage` (`egc-demo-v3`) + semilla `data/sites.json` | Permite evaluar el flujo completo, modo claro/oscuro, analítica, notificaciones y etapas personalizadas sin levantar servidor ni base de datos. |
| **API demo con persistencia (`server/demo-api.ts`)** | Esquema legacy (`sites`, `visits`, `siteFiles`, `reviews`, `deliveries`, `billing`, `siteHistory`) | Mantiene compatibilidad inmediata con la demo cuando `DATABASE_URL` está configurada. |
| **Modelo objetivo productivo (`drizzle/schema.ts`)** | 14 tablas normalizadas TIHV43 (`sitio`, `visita`, `archivo_drive`, `notificacion`, etc.) | Base definitiva para el despliegue productivo multi-empresa, con integridad referencial estricta y trazabilidad por usuario/cuadrilla. |

## Flujo, escalabilidad multiempresa y control de acceso

El contrato compartido define 15 estados base (partiendo en `Asignado`), cuatro roles operativos (`jefe`, `revisor`, `terreno` y `dibujante`), catálogo de usuarios/equipos (`Equipo A`, `Equipo B`, `Dibujante 1`, `Dibujante 2`) y cuatro claves de visita (`tss_nuevo`, `survey`, `lves` y `drone`), mostradas como `TSS Nuevo`, `Survey`, `LVES` y `Drone`.

La plataforma está diseñada para escalar a distintas empresas de telecomunicaciones: desde **Crear estado** (`crear-estado.html`), el Jefe de área puede agregar, editar o eliminar etapas personalizadas (reubicando automáticamente sitios activos si una etapa personalizada se elimina) y adaptar el nombre, fase o subtítulo de las etapas de la plantilla base sin romper las transiciones activas.

El servicio de flujo bloquea saltos inválidos, entregables faltantes, comentarios de observación sobre 200 caracteres y facturación sin `monto_facturar` positivo. El plazo se calcula automáticamente como `fecha_realizada + 7 días` (o proyectado desde la visita programada) y el atraso se apaga al entregar al cliente o cerrar/anular. Una visita fallida exige motivo, confirmación explícita y habilita una ventana de **60 minutos** para que Terreno pueda revertirla si cambian las condiciones en campo, manteniendo aviso inmediato al Jefe de área.

La autorización de backend valida sesión, rol, estado activo y pertenencia del sitio (`esSitioDe`). Terreno se limita a su cuadrilla y dibujante a sus asignaciones de dibujo. Revisor no recibe `monto_facturar` y no puede facturar ni anular. Solo jefe gestiona asignaciones, edición de sitios, monto a facturar, analítica ejecutiva, exportación CSV financiera, anulación y facturación. Estas reglas se aplican en middleware tRPC, rutas estructuradas Express y el servicio de autorización.

La demo pública bajo `/api/demo` sigue siendo un modo demostrativo para GitHub Pages y usa actores ficticios (`shared/demo-users.ts`). Las operaciones productivas bajo `/api/sites/...` requieren sesión firmada. Los archivos se guardan como enlaces y metadatos ficticios; Google Drive no es necesario para ejecutar la demostración.

## Calidad y CI

```bash
pnpm check
pnpm test
pnpm build
pnpm db:migrate
```

La suite Vitest (26 archivos, 163 pruebas) cubre estados, transiciones, requisitos de los cuatro tipos de visita, duplicados, plazo y atraso dinámicos, programación/reagendamiento, edición de sitios y montos, observaciones, anulación, visita fallida con ventana de reversión, notificaciones por rol, exportación CSV, analítica ejecutiva, tema claro/oscuro, modales corporativos y RBAC/IDOR. GitHub Actions ejecuta instalación reproducible, TypeScript, pruebas y build en cada push y pull request hacia `main` o `develop`. El workflow de Pages se mantiene separado cuando se configure en el repositorio.

## Stack implementado frente al informe

El informe de Diseño Etapa II propone Next.js, Django REST Framework, PostgreSQL, Google OAuth/JWT, Google Drive, Vercel y Render o Cloud Run. Este repositorio implementa el prototipo funcional con vistas HTML/CSS/ES Modules empaquetadas con Vite, Express, tRPC, TypeScript, Drizzle ORM y MySQL-compatible. La separación de responsabilidades y las reglas de negocio se mantienen, pero los proveedores y frameworks no se sustituyen automáticamente.

El mapa usa Leaflet y OpenStreetMap en la demo. El pronóstico usa Open-Meteo sin clave. Para producción deben configurarse límites, políticas de uso y un proveedor meteorológico aprobado. OAuth real depende de las credenciales del entorno. La integración real con Google Drive también depende de credenciales OAuth y permisos de la carpeta; el repositorio funciona sin ellas mediante enlaces ficticios persistidos.
