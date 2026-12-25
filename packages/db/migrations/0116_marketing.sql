CREATE TABLE `marketing_campaigns` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`channel_id` integer NOT NULL,
	`name` text NOT NULL,
	`code` text NOT NULL,
	`also` text NOT NULL,
	`links` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `marketing_campaigns_public_id_uq` ON `marketing_campaigns` (`public_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `marketing_campaigns_code_uq` ON `marketing_campaigns` (`channel_id`,`code`);--> statement-breakpoint
CREATE TABLE `order_sources` (
	`order_id` integer PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`campaign` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade
);
