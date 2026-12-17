CREATE TABLE `product_related` (
	`product_id` integer NOT NULL,
	`related_product_id` integer NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`product_id`, `related_product_id`),
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`related_product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "product_related_self_ck" CHECK("product_related"."product_id" <> "product_related"."related_product_id")
);
--> statement-breakpoint
CREATE INDEX `product_related_product_idx` ON `product_related` (`product_id`,`position`);