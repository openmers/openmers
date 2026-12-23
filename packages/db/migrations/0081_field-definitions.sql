CREATE TABLE `field_definitions` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`entity` text NOT NULL,
	`key` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`type` text NOT NULL,
	`list` integer DEFAULT false NOT NULL,
	`translated` integer DEFAULT false NOT NULL,
	`rules` text NOT NULL,
	`public` integer DEFAULT false NOT NULL,
	`labels` text NOT NULL,
	`position` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `field_definitions_public_id_uq` ON `field_definitions` (`public_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `field_definitions_entity_key_uq` ON `field_definitions` (`entity`,`key`);--> statement-breakpoint
CREATE INDEX `field_definitions_entity_position_idx` ON `field_definitions` (`entity`,`position`);