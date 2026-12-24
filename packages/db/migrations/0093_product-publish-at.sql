ALTER TABLE `products` ADD `publish_at` integer;--> statement-breakpoint
CREATE INDEX `products_publish_at_idx` ON `products` (`publish_at`) WHERE "products"."publish_at" IS NOT NULL;