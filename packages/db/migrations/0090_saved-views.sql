CREATE TABLE `saved_views` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`admin_id` integer NOT NULL,
	`screen` text NOT NULL,
	`name` text NOT NULL,
	`filters` text NOT NULL,
	`hidden` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`admin_id`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `saved_views_public_id_uq` ON `saved_views` (`public_id`);--> statement-breakpoint
CREATE INDEX `saved_views_admin_idx` ON `saved_views` (`admin_id`,`screen`);