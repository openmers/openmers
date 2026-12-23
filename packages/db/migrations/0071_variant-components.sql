CREATE TABLE `variant_components` (
	`variant_id` integer NOT NULL,
	`component_id` integer NOT NULL,
	`quantity` integer NOT NULL,
	`position` integer NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`variant_id`, `component_id`),
	FOREIGN KEY (`variant_id`) REFERENCES `product_variants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`component_id`) REFERENCES `product_variants`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "variant_components_quantity_ck" CHECK("variant_components"."quantity" >= 1),
	CONSTRAINT "variant_components_self_ck" CHECK("variant_components"."component_id" <> "variant_components"."variant_id")
);
--> statement-breakpoint
CREATE INDEX `variant_components_component_idx` ON `variant_components` (`component_id`);--> statement-breakpoint
ALTER TABLE `order_lines` ADD `set_parts` text;