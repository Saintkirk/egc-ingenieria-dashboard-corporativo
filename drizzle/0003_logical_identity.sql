ALTER TABLE `sites` ADD `nemonico` varchar(100) NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE `sites` ADD `alternativa` varchar(20) NOT NULL DEFAULT 'A';
--> statement-breakpoint
ALTER TABLE `sites` ADD `intento` int NOT NULL DEFAULT 1;
