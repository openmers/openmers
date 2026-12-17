CREATE TABLE `store_credit_entries` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`channel_id` integer NOT NULL,
	`customer_id` integer NOT NULL,
	`amount` integer NOT NULL,
	`currency` text NOT NULL,
	`reason` text NOT NULL,
	`order_id` integer,
	`created_by` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "store_credit_entries_amount_ck" CHECK("store_credit_entries"."amount" <> 0),
	CONSTRAINT "store_credit_entries_reason_ck" CHECK(length("store_credit_entries"."reason") <= 200)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `store_credit_entries_public_id_uq` ON `store_credit_entries` (`public_id`);--> statement-breakpoint
CREATE INDEX `store_credit_entries_customer_idx` ON `store_credit_entries` (`customer_id`,`created_at`);