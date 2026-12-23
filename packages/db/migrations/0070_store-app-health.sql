ALTER TABLE `store_apps` ADD `failures` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `store_apps` ADD `last_error` text;--> statement-breakpoint
ALTER TABLE `store_apps` ADD `alerted_at` integer;--> statement-breakpoint
ALTER TABLE `store_apps` ADD `last_used_at` integer;