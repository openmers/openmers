ALTER TABLE `product_variants` ADD `cost` integer;--> statement-breakpoint
ALTER TABLE `product_variants` ADD `cost_currency` text;--> statement-breakpoint
ALTER TABLE `product_variants` ADD `origin_country` text;--> statement-breakpoint
ALTER TABLE `product_variants` ADD `hs_code` text;--> statement-breakpoint
ALTER TABLE `product_variants` ADD `unit_measure` text;--> statement-breakpoint
ALTER TABLE `products` ADD `vendor` text;--> statement-breakpoint
ALTER TABLE `products` ADD `product_type` text;--> statement-breakpoint
ALTER TABLE `products` ADD `tags` text;