CREATE TABLE `offer_stats` (
	`offer_id` integer NOT NULL,
	`day` text NOT NULL,
	`event` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`offer_id`, `day`, `event`),
	FOREIGN KEY (`offer_id`) REFERENCES `offers`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "offer_stats_count_ck" CHECK("offer_stats"."count" >= 0)
);
--> statement-breakpoint
CREATE TABLE `offers` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`channel_id` integer NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`state` text DEFAULT 'draft' NOT NULL,
	`starts_at` integer,
	`ends_at` integer,
	`config` text NOT NULL,
	`audience` text NOT NULL,
	`promotions` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "offers_name_ck" CHECK(length("offers"."name") > 0),
	CONSTRAINT "offers_state_ck" CHECK("offers"."state" IN ('draft', 'active', 'paused')),
	CONSTRAINT "offers_window_ck" CHECK("offers"."starts_at" IS NULL OR "offers"."ends_at" IS NULL OR "offers"."starts_at" < "offers"."ends_at")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `offers_public_id_uq` ON `offers` (`public_id`);--> statement-breakpoint
CREATE INDEX `offers_channel_idx` ON `offers` (`channel_id`,`state`,`kind`);