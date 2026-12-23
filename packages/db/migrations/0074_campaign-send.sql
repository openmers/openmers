ALTER TABLE `email_campaigns` ADD `channel_id` integer REFERENCES channels(id);--> statement-breakpoint
ALTER TABLE `email_campaigns` ADD `queued_count` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `email_campaigns` ADD `queued_to` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `email_campaigns` ADD `sent_count` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `email_campaigns` ADD `skipped_count` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `email_campaigns_channel_idx` ON `email_campaigns` (`channel_id`,`created_at`);--> statement-breakpoint
UPDATE `email_campaigns` SET `channel_id` = (SELECT `id` FROM `channels` ORDER BY `is_default` DESC, `id` LIMIT 1);
