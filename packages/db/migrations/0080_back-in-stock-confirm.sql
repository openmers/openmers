ALTER TABLE `bia_back_in_stock_subscriptions` ADD `confirmed_at` integer;--> statement-breakpoint
UPDATE `bia_back_in_stock_subscriptions` SET `confirmed_at` = `created_at`;