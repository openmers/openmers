ALTER TABLE `notification_log` ADD `order_public_id` text;--> statement-breakpoint
ALTER TABLE `notification_log` ADD `fulfillment_public_id` text;--> statement-breakpoint
CREATE INDEX `notification_log_order_idx` ON `notification_log` (`order_public_id`,`id`) WHERE "notification_log"."order_public_id" IS NOT NULL;