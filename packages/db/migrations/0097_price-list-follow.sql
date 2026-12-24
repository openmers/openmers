ALTER TABLE `price_lists` ADD `follow_rule` text;--> statement-breakpoint
ALTER TABLE `prices` ADD `derived` integer DEFAULT false NOT NULL;