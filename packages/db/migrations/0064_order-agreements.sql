CREATE TABLE `order_agreements` (
	`order_id` integer PRIMARY KEY NOT NULL,
	`content_hash` text NOT NULL,
	`storage_key` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action
);
