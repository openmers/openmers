ALTER TABLE `carts` ADD `tip` text;--> statement-breakpoint
ALTER TABLE `orders` ADD `tip` integer DEFAULT 0 NOT NULL;