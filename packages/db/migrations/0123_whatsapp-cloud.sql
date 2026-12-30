CREATE TABLE `whatsapp_accounts` (
	`channel_id` integer PRIMARY KEY NOT NULL,
	`phone_id` text NOT NULL,
	`account_id` text NOT NULL,
	`app_id` text NOT NULL,
	`phone` text NOT NULL,
	`hears` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `whatsapp_templates` (
	`channel_id` integer NOT NULL,
	`name` text NOT NULL,
	`meta_id` text NOT NULL,
	`status` text NOT NULL,
	`reason` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`channel_id`, `name`),
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `whatsapp_sends_provider_idx` ON `whatsapp_sends` (`provider_id`);