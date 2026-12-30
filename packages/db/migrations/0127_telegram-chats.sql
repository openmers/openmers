CREATE TABLE `telegram_chats` (
	`id` integer PRIMARY KEY NOT NULL,
	`channel_id` integer NOT NULL,
	`chat_id` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `telegram_chats_chat_uq` ON `telegram_chats` (`channel_id`,`chat_id`);--> statement-breakpoint
ALTER TABLE `telegram_bots` ADD `template` text;--> statement-breakpoint
ALTER TABLE `telegram_bots` ADD `order_buttons` integer DEFAULT false NOT NULL;--> statement-breakpoint
INSERT INTO `telegram_chats` (`channel_id`, `chat_id`, `kind`, `name`, `created_at`) SELECT `channel_id`, `test_chat`, 'person', coalesce(`test_name`, `test_chat`), `updated_at` FROM `telegram_bots` WHERE `test_chat` IS NOT NULL;
