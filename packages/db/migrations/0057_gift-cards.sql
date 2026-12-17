CREATE TABLE `gift_cards` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`channel_id` integer NOT NULL,
	`code_hash` text NOT NULL,
	`code_last4` text NOT NULL,
	`amount` integer NOT NULL,
	`currency` text NOT NULL,
	`note` text,
	`status` text NOT NULL,
	`redeemed_by_customer_id` integer,
	`redeemed_at` integer,
	`expires_at` integer,
	`created_by` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`redeemed_by_customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "gift_cards_status_ck" CHECK("gift_cards"."status" IN ('active', 'redeemed', 'void')),
	CONSTRAINT "gift_cards_amount_ck" CHECK("gift_cards"."amount" > 0),
	CONSTRAINT "gift_cards_note_ck" CHECK("gift_cards"."note" IS NULL OR length("gift_cards"."note") <= 200),
	CONSTRAINT "gift_cards_currency_ck" CHECK(length("gift_cards"."currency") = 3)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `gift_cards_public_id_uq` ON `gift_cards` (`public_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `gift_cards_code_hash_uq` ON `gift_cards` (`code_hash`);--> statement-breakpoint
CREATE INDEX `gift_cards_channel_idx` ON `gift_cards` (`channel_id`,`created_at`);