CREATE TABLE `visit_salts` (
	`day` text PRIMARY KEY NOT NULL,
	`salt` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `visits` (
	`channel_id` integer NOT NULL,
	`day` text NOT NULL,
	`visitor` text NOT NULL,
	`step` integer DEFAULT 0 NOT NULL,
	`page_views` integer DEFAULT 1 NOT NULL,
	`path` text NOT NULL,
	`source` text DEFAULT '' NOT NULL,
	`country` text,
	`device` text NOT NULL,
	`last_seen_at` integer NOT NULL,
	PRIMARY KEY(`channel_id`, `day`, `visitor`),
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "visits_step_ck" CHECK("visits"."step" BETWEEN 0 AND 4)
);
--> statement-breakpoint
CREATE INDEX `visits_channel_seen_idx` ON `visits` (`channel_id`,`last_seen_at`);--> statement-breakpoint
ALTER TABLE `order_lines` ADD `unit_cost` integer;