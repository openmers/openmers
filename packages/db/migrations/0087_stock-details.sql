ALTER TABLE `stock_levels` ADD `damaged` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `stock_levels` ADD `quality` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `stock_levels` ADD `bin` text;--> statement-breakpoint
ALTER TABLE `stock_movements` ADD `held` integer;--> statement-breakpoint
ALTER TABLE `stock_movements` ADD `reason` text;--> statement-breakpoint
ALTER TABLE `stock_movements` ADD `note` text;--> statement-breakpoint
ALTER TABLE `stock_movements` ADD `actor_type` text;--> statement-breakpoint
ALTER TABLE `stock_movements` ADD `actor_id` integer;