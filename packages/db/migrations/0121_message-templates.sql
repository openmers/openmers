CREATE TABLE `message_templates` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`channel_id` integer NOT NULL,
	`name` text NOT NULL,
	`channel` text NOT NULL,
	`subject` text DEFAULT '' NOT NULL,
	`preview_text` text DEFAULT '' NOT NULL,
	`blocks` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `message_templates_public_id_uq` ON `message_templates` (`public_id`);--> statement-breakpoint
CREATE INDEX `message_templates_channel_idx` ON `message_templates` (`channel_id`,`updated_at`);--> statement-breakpoint
ALTER TABLE `email_campaigns` ADD `blocks` text;--> statement-breakpoint
ALTER TABLE `email_campaigns` ADD `preview_text` text DEFAULT '' NOT NULL;