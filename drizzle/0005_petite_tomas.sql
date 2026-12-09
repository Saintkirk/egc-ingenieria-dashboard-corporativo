CREATE TABLE `archivo_drive` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sitio_id` int NOT NULL,
	`file_id` varchar(180) NOT NULL,
	`url` varchar(700) NOT NULL,
	`nombre` varchar(240) NOT NULL,
	`tipo` varchar(32) NOT NULL,
	`mime_type` varchar(120),
	`metadata` json,
	`version` int NOT NULL DEFAULT 1,
	`registrado_por` int NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `archivo_drive_id` PRIMARY KEY(`id`),
	CONSTRAINT `archivo_sitio_file_uq` UNIQUE(`sitio_id`,`file_id`)
);
--> statement-breakpoint
CREATE TABLE `asignacion_dibujo` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sitio_id` int NOT NULL,
	`dibujante_id` int NOT NULL,
	`asignado_por` int NOT NULL,
	`estado` varchar(24) NOT NULL DEFAULT 'activa',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `asignacion_dibujo_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `cliente` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nombre` varchar(120) NOT NULL,
	`activo` int NOT NULL DEFAULT 1,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `cliente_id` PRIMARY KEY(`id`),
	CONSTRAINT `cliente_nombre_unique` UNIQUE(`nombre`)
);
--> statement-breakpoint
CREATE TABLE `entrega` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sitio_id` int NOT NULL,
	`realizada_por` int NOT NULL,
	`numero` int NOT NULL DEFAULT 1,
	`resultado_cliente` varchar(32) NOT NULL DEFAULT 'pendiente',
	`comentario` varchar(200),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `entrega_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `equipo` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nombre` varchar(120) NOT NULL,
	`activo` int NOT NULL DEFAULT 1,
	CONSTRAINT `equipo_id` PRIMARY KEY(`id`),
	CONSTRAINT `equipo_nombre_unique` UNIQUE(`nombre`)
);
--> statement-breakpoint
CREATE TABLE `historial_estado` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sitio_id` int NOT NULL,
	`estado_anterior` varchar(32),
	`estado_nuevo` varchar(32) NOT NULL,
	`accion` varchar(48) NOT NULL,
	`actor_id` int NOT NULL,
	`comentario` varchar(200),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `historial_estado_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `miembro_equipo` (
	`equipo_id` int NOT NULL,
	`usuario_id` int NOT NULL,
	`desde` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `miembro_equipo_equipo_id_usuario_id_pk` PRIMARY KEY(`equipo_id`,`usuario_id`)
);
--> statement-breakpoint
CREATE TABLE `notificacion` (
	`id` int AUTO_INCREMENT NOT NULL,
	`usuario_id` int NOT NULL,
	`sitio_id` int,
	`tipo` varchar(40) NOT NULL,
	`mensaje` varchar(240) NOT NULL,
	`leida` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `notificacion_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `requisito_entregable` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tipo_visita` varchar(32) NOT NULL,
	`cliente_id` int,
	`entregable` varchar(32) NOT NULL,
	`etapa` varchar(32) NOT NULL,
	`obligatorio` int NOT NULL DEFAULT 1,
	CONSTRAINT `requisito_entregable_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `revision` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sitio_id` int NOT NULL,
	`revisor_id` int NOT NULL,
	`resultado` varchar(24) NOT NULL,
	`destino_observacion` varchar(24),
	`comentario` varchar(200),
	`fotomontaje_archivo_id` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `revision_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sitio` (
	`id` int AUTO_INCREMENT NOT NULL,
	`cliente_id` int NOT NULL,
	`codigo_subtel` varchar(32),
	`nemonico` varchar(100) NOT NULL,
	`alternativa` varchar(20) NOT NULL,
	`intento` int NOT NULL,
	`nombre` varchar(160) NOT NULL,
	`tipo_visita` varchar(32) NOT NULL,
	`equipo_id` int NOT NULL,
	`estado` varchar(32) NOT NULL DEFAULT 'recibido',
	`plazo` timestamp,
	`monto_facturar` double,
	`zona` varchar(80),
	`latitud` double,
	`longitud` double,
	`elevacion` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `sitio_id` PRIMARY KEY(`id`),
	CONSTRAINT `sitio_identidad_uq` UNIQUE(`cliente_id`,`nemonico`,`alternativa`,`intento`)
);
--> statement-breakpoint
CREATE TABLE `tarifa_visita_fallida` (
	`id` int AUTO_INCREMENT NOT NULL,
	`cliente_id` int NOT NULL,
	`zona` varchar(80) NOT NULL,
	`monto` double NOT NULL,
	`vigente_desde` timestamp NOT NULL,
	`vigente_hasta` timestamp,
	`activo` int NOT NULL DEFAULT 1,
	CONSTRAINT `tarifa_visita_fallida_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `usuario` (
	`id` int AUTO_INCREMENT NOT NULL,
	`open_id` varchar(128),
	`nombre` varchar(160) NOT NULL,
	`email` varchar(320) NOT NULL,
	`rol` enum('jefe','revisor','terreno','contratista','dibujante') NOT NULL,
	`activo` int NOT NULL DEFAULT 1,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `usuario_id` PRIMARY KEY(`id`),
	CONSTRAINT `usuario_open_id_unique` UNIQUE(`open_id`),
	CONSTRAINT `usuario_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `visita` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sitio_id` int NOT NULL,
	`equipo_id` int NOT NULL,
	`fecha_programada` timestamp NOT NULL,
	`fecha_realizada` timestamp,
	`plazo_calculado` timestamp,
	`resultado` varchar(24) NOT NULL DEFAULT 'pendiente',
	`tarifa_visita_fallida_id` int,
	`registrado_por` int NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `visita_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `users` MODIFY COLUMN `role` enum('user','admin','jefe','revisor','terreno','contratista','dibujante') NOT NULL DEFAULT 'user';--> statement-breakpoint
ALTER TABLE `users` ADD `active` int DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `archivo_drive` ADD CONSTRAINT `archivo_drive_sitio_id_sitio_id_fk` FOREIGN KEY (`sitio_id`) REFERENCES `sitio`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `archivo_drive` ADD CONSTRAINT `archivo_drive_registrado_por_usuario_id_fk` FOREIGN KEY (`registrado_por`) REFERENCES `usuario`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `asignacion_dibujo` ADD CONSTRAINT `asignacion_dibujo_sitio_id_sitio_id_fk` FOREIGN KEY (`sitio_id`) REFERENCES `sitio`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `asignacion_dibujo` ADD CONSTRAINT `asignacion_dibujo_dibujante_id_usuario_id_fk` FOREIGN KEY (`dibujante_id`) REFERENCES `usuario`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `asignacion_dibujo` ADD CONSTRAINT `asignacion_dibujo_asignado_por_usuario_id_fk` FOREIGN KEY (`asignado_por`) REFERENCES `usuario`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `entrega` ADD CONSTRAINT `entrega_sitio_id_sitio_id_fk` FOREIGN KEY (`sitio_id`) REFERENCES `sitio`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `entrega` ADD CONSTRAINT `entrega_realizada_por_usuario_id_fk` FOREIGN KEY (`realizada_por`) REFERENCES `usuario`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `historial_estado` ADD CONSTRAINT `historial_estado_sitio_id_sitio_id_fk` FOREIGN KEY (`sitio_id`) REFERENCES `sitio`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `historial_estado` ADD CONSTRAINT `historial_estado_actor_id_usuario_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `usuario`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `miembro_equipo` ADD CONSTRAINT `miembro_equipo_equipo_id_equipo_id_fk` FOREIGN KEY (`equipo_id`) REFERENCES `equipo`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `miembro_equipo` ADD CONSTRAINT `miembro_equipo_usuario_id_usuario_id_fk` FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notificacion` ADD CONSTRAINT `notificacion_usuario_id_usuario_id_fk` FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notificacion` ADD CONSTRAINT `notificacion_sitio_id_sitio_id_fk` FOREIGN KEY (`sitio_id`) REFERENCES `sitio`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `requisito_entregable` ADD CONSTRAINT `requisito_entregable_cliente_id_cliente_id_fk` FOREIGN KEY (`cliente_id`) REFERENCES `cliente`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `revision` ADD CONSTRAINT `revision_sitio_id_sitio_id_fk` FOREIGN KEY (`sitio_id`) REFERENCES `sitio`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `revision` ADD CONSTRAINT `revision_revisor_id_usuario_id_fk` FOREIGN KEY (`revisor_id`) REFERENCES `usuario`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `revision` ADD CONSTRAINT `revision_fotomontaje_archivo_id_archivo_drive_id_fk` FOREIGN KEY (`fotomontaje_archivo_id`) REFERENCES `archivo_drive`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sitio` ADD CONSTRAINT `sitio_cliente_id_cliente_id_fk` FOREIGN KEY (`cliente_id`) REFERENCES `cliente`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sitio` ADD CONSTRAINT `sitio_equipo_id_equipo_id_fk` FOREIGN KEY (`equipo_id`) REFERENCES `equipo`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tarifa_visita_fallida` ADD CONSTRAINT `tarifa_visita_fallida_cliente_id_cliente_id_fk` FOREIGN KEY (`cliente_id`) REFERENCES `cliente`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `visita` ADD CONSTRAINT `visita_sitio_id_sitio_id_fk` FOREIGN KEY (`sitio_id`) REFERENCES `sitio`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `visita` ADD CONSTRAINT `visita_equipo_id_equipo_id_fk` FOREIGN KEY (`equipo_id`) REFERENCES `equipo`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `visita` ADD CONSTRAINT `visita_tarifa_visita_fallida_id_tarifa_visita_fallida_id_fk` FOREIGN KEY (`tarifa_visita_fallida_id`) REFERENCES `tarifa_visita_fallida`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `visita` ADD CONSTRAINT `visita_registrado_por_usuario_id_fk` FOREIGN KEY (`registrado_por`) REFERENCES `usuario`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `archivo_sitio_idx` ON `archivo_drive` (`sitio_id`);--> statement-breakpoint
CREATE INDEX `asignacion_dibujo_sitio_idx` ON `asignacion_dibujo` (`sitio_id`);--> statement-breakpoint
CREATE INDEX `asignacion_dibujo_dibujante_idx` ON `asignacion_dibujo` (`dibujante_id`);--> statement-breakpoint
CREATE INDEX `cliente_activo_idx` ON `cliente` (`activo`);--> statement-breakpoint
CREATE INDEX `entrega_sitio_idx` ON `entrega` (`sitio_id`);--> statement-breakpoint
CREATE INDEX `historial_estado_sitio_idx` ON `historial_estado` (`sitio_id`);--> statement-breakpoint
CREATE INDEX `notificacion_usuario_idx` ON `notificacion` (`usuario_id`,`leida`);--> statement-breakpoint
CREATE INDEX `requisito_tipo_idx` ON `requisito_entregable` (`tipo_visita`,`cliente_id`);--> statement-breakpoint
CREATE INDEX `revision_sitio_idx` ON `revision` (`sitio_id`);--> statement-breakpoint
CREATE INDEX `sitio_estado_idx` ON `sitio` (`estado`);--> statement-breakpoint
CREATE INDEX `sitio_plazo_idx` ON `sitio` (`plazo`);--> statement-breakpoint
CREATE INDEX `sitio_cliente_idx` ON `sitio` (`cliente_id`);--> statement-breakpoint
CREATE INDEX `tarifa_zona_idx` ON `tarifa_visita_fallida` (`zona`,`activo`);--> statement-breakpoint
CREATE INDEX `usuario_rol_activo_idx` ON `usuario` (`rol`,`activo`);--> statement-breakpoint
CREATE INDEX `visita_semana_idx` ON `visita` (`fecha_programada`);--> statement-breakpoint
CREATE INDEX `visita_sitio_idx` ON `visita` (`sitio_id`);