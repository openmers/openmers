ALTER TABLE `promotion_usage` ADD `email` text;--> statement-breakpoint
CREATE INDEX `promotion_usage_email_idx` ON `promotion_usage` (`promotion_id`,`email`);