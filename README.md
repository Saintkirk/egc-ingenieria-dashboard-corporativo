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

## Base de datos normalizada

La migración `drizzle/0005_petite_tomas.sql` crea las 14 entidades del diccionario TIHV43: `cliente`, `usuario`, `equipo`, `miembro_equipo`, `tarifa_visita_fallida`, `sitio`, `visita`, `archivo_drive`, `requisito_entregable`, `asignacion_dibujo`, `revision`, `entrega`, `historial_estado` y `notificacion`. La migración `drizzle/0006_amazing_timeslip.sql` añade el índice operativo de `semana` en `visita`.

`sitio` usa la identidad única `(cliente_id, nemonico, alternativa, intento)`. `codigo_subtel` es opcional y no único. La regla de negocio permite ese código solo para WOM. Las tablas de negocio usan `ON DELETE RESTRICT`; `miembro_equipo` usa `CASCADE` en sus dos relaciones. Los índices cubren `estado`, `plazo`, `cliente_id` y `semana`. La combinación `(sitio_id, file_id)` es única en `archivo_drive`.

El esquema legacy (`sites`, `visits`, `siteFiles` y tablas relacionadas) se conserva para que la demo existente siga funcionando durante la transición. Las entidades normalizadas son la base del desarrollo productivo.

## Flujo y control de acceso

El contrato compartido define 15 estados, cinco roles (`jefe`, `revisor`, `terreno`, `contratista` y `dibujante`) y cuatro claves de visita (`tss_nuevo`, `survey`, `lves` y `drone`). Las etiquetas visibles son `TSS Nuevo`, `Survey`, `LVES` y `Drone`.

El servicio de flujo bloquea saltos inválidos, entregables faltantes, comentarios de observación sobre 200 caracteres y facturación sin `monto_facturar` positivo. El plazo se calcula como `fecha_realizada + 7 días`. Una visita fallida exige zona y tarifa vigente antes de pasar a facturación.

La autorización de backend valida sesión, rol, estado activo y pertenencia del sitio. Terreno se limita a su equipo, contratista a sus asignaciones y dibujante a sus asignaciones de dibujo. Revisor no recibe `monto_facturar` y no puede facturar ni anular. Solo jefe gestiona usuarios, monto, anulación y facturación. Estas reglas se aplican en middleware tRPC, rutas estructuradas Express y el servicio de autorización.

La demo pública bajo `/api/demo` sigue siendo un modo demostrativo para GitHub Pages y usa actores ficticios. Las operaciones productivas bajo `/api/sites/...` requieren sesión firmada. Los archivos se guardan como enlaces y metadatos ficticios; Google Drive no es necesario para ejecutar la demostración.

## Calidad y CI

```bash
pnpm check
pnpm test
pnpm build
pnpm db:migrate
```

La suite Vitest cubre estados, transiciones, requisitos de los cuatro tipos de visita, duplicados, plazo, observaciones, anulación, visita fallida y RBAC/IDOR. GitHub Actions ejecuta instalación reproducible, TypeScript, pruebas y build en cada push y pull request hacia `main` o `develop`. El workflow de Pages se mantiene separado cuando se configure en el repositorio.

## Stack implementado frente al informe

El informe de Diseño Etapa II propone Next.js, Django REST Framework, PostgreSQL, Google OAuth/JWT, Google Drive, Vercel y Render o Cloud Run. Este repositorio implementa el prototipo funcional con React/Vite, vistas HTML estáticas, Express, tRPC, TypeScript, Drizzle ORM y MySQL-compatible. La separación de responsabilidades y las reglas de negocio se mantienen, pero los proveedores y frameworks no se sustituyen automáticamente.

El mapa usa Leaflet y OpenStreetMap en la demo. El pronóstico usa Open-Meteo sin clave. Para producción deben configurarse límites, políticas de uso y un proveedor meteorológico aprobado. OAuth real depende de las credenciales del entorno. La integración real con Google Drive también depende de credenciales OAuth y permisos de la carpeta; el repositorio funciona sin ellas mediante enlaces ficticios persistidos.
