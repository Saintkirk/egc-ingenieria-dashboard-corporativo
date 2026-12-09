DROP INDEX `visita_semana_idx` ON `visita`;--> statement-breakpoint
ALTER TABLE `visita` ADD `semana` varchar(12);--> statement-breakpoint
CREATE INDEX `visita_semana_idx` ON `visita` (`semana`);