CREATE TABLE `telegram_order_chats` (
	`id` integer PRIMARY KEY NOT NULL,
	`order_id` integer NOT NULL,
	`customer_id` integer,
	`bot_id` text NOT NULL,
	`chat_id` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `telegram_order_chats_order_uq` ON `telegram_order_chats` (`order_id`,`bot_id`);--> statement-breakpoint
CREATE INDEX `telegram_order_chats_customer_idx` ON `telegram_order_chats` (`customer_id`,`bot_id`);--> statement-breakpoint
CREATE INDEX `telegram_order_chats_chat_idx` ON `telegram_order_chats` (`bot_id`,`chat_id`);--> statement-breakpoint
ALTER TABLE `telegram_sends` ADD `type` text;--> statement-breakpoint
ALTER TABLE `telegram_sends` ADD `order_public_id` text;--> statement-breakpoint
CREATE INDEX `telegram_sends_order_idx` ON `telegram_sends` (`order_public_id`);