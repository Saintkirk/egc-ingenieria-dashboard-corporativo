CREATE TABLE `billing` (
	`id` int AUTO_INCREMENT NOT NULL,
	`siteId` int NOT NULL,
	`amount` double NOT NULL,
	`currency` varchar(3) NOT NULL DEFAULT 'CLP',
	`type` varchar(20) NOT NULL DEFAULT 'normal',
	`status` varchar(16) NOT NULL DEFAULT 'pending',
	`billedBy` varchar(100) NOT NULL,
	`billedAt` timestamp,
	`comment` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `billing_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `deliveries` (
	`id` int AUTO_INCREMENT NOT NULL,
	`siteId` int NOT NULL,
	`number` int NOT NULL DEFAULT 1,
	`channel` varchar(16) NOT NULL,
	`sentBy` varchar(100) NOT NULL,
	`sentAt` timestamp NOT NULL DEFAULT (now()),
	`clientResult` varchar(16) NOT NULL DEFAULT 'pending',
	`comment` text,
	`registeredBy` varchar(100) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `deliveries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `fileTypes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`key` varchar(32) NOT NULL,
	`label` varchar(120) NOT NULL,
	`mimeTypes` json,
	CONSTRAINT `fileTypes_id` PRIMARY KEY(`id`),
	CONSTRAINT `fileTypes_key_unique` UNIQUE(`key`)
);
--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` int AUTO_INCREMENT NOT NULL,
	`siteId` int NOT NULL,
	`round` int NOT NULL DEFAULT 1,
	`reviewer` varchar(100) NOT NULL,
	`result` varchar(16) NOT NULL,
	`observedObject` varchar(24),
	`returnsTo` varchar(24),
	`comment` text,
	`fotomontajeFileId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `reviews_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `visitFailureTariffs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`zonaChile` varchar(40) NOT NULL,
	`cliente` varchar(80),
	`monto` double NOT NULL,
	`vigenteDesde` varchar(10) NOT NULL,
	`vigenteHasta` varchar(10),
	`active` int NOT NULL DEFAULT 1,
	CONSTRAINT `visitFailureTariffs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `visitTypeRequirements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`visitType` varchar(40) NOT NULL,
	`fileType` varchar(32) NOT NULL,
	`stage` varchar(24) NOT NULL,
	`mandatory` int NOT NULL DEFAULT 1,
	CONSTRAINT `visitTypeRequirements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `visits` (
	`id` int AUTO_INCREMENT NOT NULL,
	`siteId` int NOT NULL,
	`team` varchar(60) NOT NULL,
	`scheduledDate` varchar(10) NOT NULL,
	`completedDate` varchar(10),
	`result` varchar(16) NOT NULL DEFAULT 'pending',
	`rescheduled` int NOT NULL DEFAULT 0,
	`failureReason` text,
	`rfValidation` varchar(40),
	`rfFeasibility` varchar(40),
	`rfTechnology` varchar(40),
	`rfOrientation` varchar(40),
	`calculatedDeadline` varchar(10),
	`createdBy` varchar(100) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `visits_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `sites` DROP INDEX `sites_codigoSubtel_unique`;--> statement-breakpoint
ALTER TABLE `siteFiles` ADD `mimeType` varchar(120);--> statement-breakpoint
ALTER TABLE `siteFiles` ADD `metadata` json;--> statement-breakpoint
ALTER TABLE `siteFiles` ADD `sha256` varchar(64);--> statement-breakpoint
ALTER TABLE `siteFiles` ADD `fileId` varchar(160);--> statement-breakpoint
ALTER TABLE `siteFiles` ADD `uploadedBy` varchar(100);--> statement-breakpoint
	ALTER TABLE `sites` ADD `tipoSolucion` varchar(80);--> statement-breakpoint
ALTER TABLE `sites` ADD `semanaAsignacion` varchar(12);--> statement-breakpoint
ALTER TABLE `sites` ADD `region` varchar(80);--> statement-breakpoint
ALTER TABLE `sites` ADD `zonaChile` varchar(40);--> statement-breakpoint
ALTER TABLE `sites` ADD `accesoPendiente` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `sites` ADD `acompananteCliente` varchar(120);--> statement-breakpoint
ALTER TABLE `sites` ADD `montoAdjudicado` double;--> statement-breakpoint
ALTER TABLE `sites` ADD `moneda` varchar(3) DEFAULT 'CLP';--> statement-breakpoint
ALTER TABLE `sites` ADD `origen` varchar(20) DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE `sites` ADD `mensajeOrigenId` varchar(160);--> statement-breakpoint
ALTER TABLE `sites` ADD `creadoPor` varchar(100);--> statement-breakpoint
ALTER TABLE `sites` ADD `motivoAnulacion` text;--> statement-breakpoint
ALTER TABLE `sites` ADD `motivoVisitaFallida` text;--> statement-breakpoint
ALTER TABLE `sites` ADD `sitioAnteriorId` int;
