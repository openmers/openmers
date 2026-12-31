CREATE TABLE `offer_signups` (
	`id` integer PRIMARY KEY NOT NULL,
	`offer_id` integer NOT NULL,
	`email` text NOT NULL,
	`prize` integer,
	`code` text,
	`expires_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`offer_id`) REFERENCES `offers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `offer_signups_email_uq` ON `offer_signups` (`offer_id`,`email`);--> statement-breakpoint
CREATE INDEX `offer_signups_who_idx` ON `offer_signups` (`email`);--> statement-breakpoint
ALTER TABLE `promotion_codes` ADD `expires_at` integer;