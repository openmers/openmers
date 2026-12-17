CREATE TABLE `markets` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`channel_id` integer NOT NULL,
	`name` text NOT NULL,
	`currency` text NOT NULL,
	`lang` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "markets_currency_ck" CHECK(length("markets"."currency") = 3),
	CONSTRAINT "markets_lang_ck" CHECK(length("markets"."lang") BETWEEN 2 AND 10)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `markets_public_id_uq` ON `markets` (`public_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `markets_channel_name_uq` ON `markets` (`channel_id`,`name`);--> statement-breakpoint
CREATE INDEX `markets_channel_position_idx` ON `markets` (`channel_id`,`position`);