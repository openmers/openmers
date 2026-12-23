CREATE TABLE `stock_order_items` (
	`id` integer PRIMARY KEY NOT NULL,
	`stock_order_id` integer NOT NULL,
	`variant_id` integer NOT NULL,
	`quantity` integer NOT NULL,
	`received` integer DEFAULT 0 NOT NULL,
	`rejected` integer DEFAULT 0 NOT NULL,
	`unit_cost` integer,
	FOREIGN KEY (`stock_order_id`) REFERENCES `stock_orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`variant_id`) REFERENCES `product_variants`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "stock_order_items_counts_ck" CHECK("stock_order_items"."quantity" > 0 AND "stock_order_items"."received" >= 0 AND "stock_order_items"."rejected" >= 0
        AND "stock_order_items"."received" + "stock_order_items"."rejected" <= "stock_order_items"."quantity")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stock_order_items_variant_uq` ON `stock_order_items` (`stock_order_id`,`variant_id`);--> statement-breakpoint
CREATE INDEX `stock_order_items_variant_idx` ON `stock_order_items` (`variant_id`);--> statement-breakpoint
CREATE TABLE `stock_orders` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`kind` text NOT NULL,
	`seq` integer NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`source_location_id` integer,
	`supplier_id` integer,
	`location_id` integer NOT NULL,
	`currency` text,
	`reference` text,
	`note` text,
	`carrier` text,
	`tracking_number` text,
	`expected_at` integer,
	`sent_at` integer,
	`finished_at` integer,
	`version` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`source_location_id`) REFERENCES `stock_locations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`location_id`) REFERENCES `stock_locations`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "stock_orders_kind_ck" CHECK("stock_orders"."kind" IN ('transfer', 'purchase')),
	CONSTRAINT "stock_orders_status_ck" CHECK("stock_orders"."status" IN ('draft', 'open', 'closed', 'cancelled')),
	CONSTRAINT "stock_orders_source_ck" CHECK(("stock_orders"."kind" = 'transfer') = ("stock_orders"."source_location_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stock_orders_public_id_uq` ON `stock_orders` (`public_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `stock_orders_seq_uq` ON `stock_orders` (`kind`,`seq`);--> statement-breakpoint
CREATE INDEX `stock_orders_status_idx` ON `stock_orders` (`kind`,`status`);--> statement-breakpoint
CREATE TABLE `suppliers` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`name` text NOT NULL,
	`contact_name` text,
	`email` text,
	`phone` text,
	`address` text,
	`note` text,
	`version` integer DEFAULT 0 NOT NULL,
	`deleted_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `suppliers_public_id_uq` ON `suppliers` (`public_id`);--> statement-breakpoint
ALTER TABLE `stock_movements` ADD `stock_order_id` integer;