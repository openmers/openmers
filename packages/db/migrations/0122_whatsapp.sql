CREATE TABLE `whatsapp_connections` (
	`channel_id` integer PRIMARY KEY NOT NULL,
	`url` text NOT NULL,
	`session_id` text NOT NULL,
	`hears` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `whatsapp_consents` (
	`id` integer PRIMARY KEY NOT NULL,
	`customer_id` integer NOT NULL,
	`phone` text NOT NULL,
	`granted` integer NOT NULL,
	`source` text NOT NULL,
	`reason` text,
	`text_version` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `whatsapp_consents_customer_idx` ON `whatsapp_consents` (`customer_id`,`id`);--> statement-breakpoint
CREATE INDEX `whatsapp_consents_phone_idx` ON `whatsapp_consents` (`phone`);--> statement-breakpoint
CREATE TABLE `whatsapp_sends` (
	`id` integer PRIMARY KEY NOT NULL,
	`channel_id` integer NOT NULL,
	`outbox_public_id` text NOT NULL,
	`recipient` text NOT NULL,
	`status` text NOT NULL,
	`provider_id` text,
	`error` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `whatsapp_sends_outbox_uq` ON `whatsapp_sends` (`outbox_public_id`);--> statement-breakpoint
CREATE INDEX `whatsapp_sends_channel_idx` ON `whatsapp_sends` (`channel_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `email_campaigns` ADD `message_channel` text DEFAULT 'email' NOT NULL;