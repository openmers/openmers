CREATE TABLE `content_entries` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`type_id` integer NOT NULL,
	`handle` text NOT NULL,
	`name` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`custom_fields` text,
	`version` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`type_id`) REFERENCES `content_types`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "content_entries_status_ck" CHECK("content_entries"."status" IN ('draft', 'active'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `content_entries_public_id_uq` ON `content_entries` (`public_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `content_entries_type_handle_uq` ON `content_entries` (`type_id`,`handle`);--> statement-breakpoint
CREATE INDEX `content_entries_type_created_idx` ON `content_entries` (`type_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `content_types` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`handle` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `content_types_public_id_uq` ON `content_types` (`public_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `content_types_handle_uq` ON `content_types` (`handle`);