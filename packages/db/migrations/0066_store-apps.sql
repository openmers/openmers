CREATE TABLE `store_app_drafts` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`app_id` integer NOT NULL,
	`base_version` integer,
	`files` text NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`status` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`app_id`) REFERENCES `store_apps`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "store_app_drafts_status_ck" CHECK("store_app_drafts"."status" IN ('open', 'applied', 'discarded'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `store_app_drafts_public_id_uq` ON `store_app_drafts` (`public_id`);--> statement-breakpoint
CREATE INDEX `store_app_drafts_app_idx` ON `store_app_drafts` (`app_id`,`status`);--> statement-breakpoint
CREATE TABLE `store_app_files` (
	`hash` text PRIMARY KEY NOT NULL,
	`content` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `store_app_records` (
	`id` integer PRIMARY KEY NOT NULL,
	`app_id` integer NOT NULL,
	`draft_id` integer DEFAULT 0 NOT NULL,
	`type` text NOT NULL,
	`key` text NOT NULL,
	`data` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`expires_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`app_id`) REFERENCES `store_apps`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `store_app_records_key_uq` ON `store_app_records` (`app_id`,`draft_id`,`type`,`key`);--> statement-breakpoint
CREATE TABLE `store_app_versions` (
	`id` integer PRIMARY KEY NOT NULL,
	`app_id` integer NOT NULL,
	`number` integer NOT NULL,
	`files` text NOT NULL,
	`manifest` text NOT NULL,
	`applied_by_admin_id` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`app_id`) REFERENCES `store_apps`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `store_app_versions_number_uq` ON `store_app_versions` (`app_id`,`number`);--> statement-breakpoint
CREATE TABLE `store_apps` (
	`id` integer PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`name` text NOT NULL,
	`current_version` integer,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `store_apps_key_uq` ON `store_apps` (`key`);