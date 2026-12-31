CREATE TABLE `offer_answers` (
	`offer_id` integer NOT NULL,
	`order_id` integer NOT NULL,
	`step` integer NOT NULL,
	`accepted` integer NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`offer_id`, `order_id`, `step`),
	FOREIGN KEY (`offer_id`) REFERENCES `offers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `offer_answers_order_idx` ON `offer_answers` (`order_id`);