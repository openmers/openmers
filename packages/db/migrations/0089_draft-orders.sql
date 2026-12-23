CREATE TABLE `draft_orders` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`channel_id` integer NOT NULL,
	`seq` integer NOT NULL,
	`cart_id` integer NOT NULL,
	`note` text,
	`sent_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cart_id`) REFERENCES `carts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `draft_orders_public_id_uq` ON `draft_orders` (`public_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `draft_orders_seq_uq` ON `draft_orders` (`seq`);--> statement-breakpoint
CREATE UNIQUE INDEX `draft_orders_cart_uq` ON `draft_orders` (`cart_id`);--> statement-breakpoint
CREATE INDEX `draft_orders_channel_idx` ON `draft_orders` (`channel_id`,`seq`);--> statement-breakpoint
ALTER TABLE `cart_lines` ADD `custom_price` integer;--> statement-breakpoint
ALTER TABLE `cart_lines` ADD `custom_name` text;--> statement-breakpoint
ALTER TABLE `carts` ADD `draft` text;