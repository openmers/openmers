CREATE TABLE `launches` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`channel_id` integer NOT NULL,
	`name` text NOT NULL,
	`scheduled` integer DEFAULT false NOT NULL,
	`starts_at` integer,
	`ends_at` integer,
	`promotions` text NOT NULL,
	`price_lists` text NOT NULL,
	`theme` text NOT NULL,
	`theme_before` text,
	`started_at` integer,
	`ended_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "launches_name_ck" CHECK(length("launches"."name") > 0),
	CONSTRAINT "launches_window_ck" CHECK("launches"."starts_at" IS NULL OR "launches"."ends_at" IS NULL OR "launches"."starts_at" < "launches"."ends_at"),
	CONSTRAINT "launches_scheduled_ck" CHECK(NOT "launches"."scheduled" OR "launches"."starts_at" IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `launches_public_id_uq` ON `launches` (`public_id`);--> statement-breakpoint
CREATE INDEX `launches_channel_idx` ON `launches` (`channel_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `launches_due_idx` ON `launches` (`scheduled`,`ended_at`,`starts_at`);