CREATE TABLE `telegram_bots` (
	`channel_id` integer PRIMARY KEY NOT NULL,
	`bot_id` text NOT NULL,
	`username` text NOT NULL,
	`name` text NOT NULL,
	`test_chat` text,
	`test_name` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `telegram_bots_bot_uq` ON `telegram_bots` (`bot_id`);--> statement-breakpoint
CREATE TABLE `telegram_consents` (
	`id` integer PRIMARY KEY NOT NULL,
	`customer_id` integer NOT NULL,
	`bot_id` text NOT NULL,
	`chat_id` text NOT NULL,
	`granted` integer NOT NULL,
	`source` text NOT NULL,
	`reason` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `telegram_consents_customer_idx` ON `telegram_consents` (`customer_id`,`bot_id`,`id`);--> statement-breakpoint
CREATE INDEX `telegram_consents_chat_idx` ON `telegram_consents` (`bot_id`,`chat_id`);--> statement-breakpoint
CREATE TABLE `telegram_sends` (
	`id` integer PRIMARY KEY NOT NULL,
	`channel_id` integer NOT NULL,
	`outbox_public_id` text NOT NULL,
	`status` text NOT NULL,
	`error` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `telegram_sends_outbox_uq` ON `telegram_sends` (`outbox_public_id`);--> statement-breakpoint
CREATE INDEX `telegram_sends_channel_idx` ON `telegram_sends` (`channel_id`,`created_at`);