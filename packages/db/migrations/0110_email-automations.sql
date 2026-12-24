CREATE TABLE `email_automation_sends` (
	`automation_id` integer NOT NULL,
	`customer_id` integer NOT NULL,
	`anchor` integer NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`automation_id`, `customer_id`, `anchor`),
	FOREIGN KEY (`automation_id`) REFERENCES `email_automations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `email_automations` (
	`id` integer PRIMARY KEY NOT NULL,
	`channel_id` integer NOT NULL,
	`kind` text NOT NULL,
	`enabled_at` integer,
	`delay_hours` integer NOT NULL,
	`subject` text NOT NULL,
	`body` text NOT NULL,
	`sent_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "email_automations_kind_ck" CHECK("email_automations"."kind" IN ('welcome', 'first_order', 'second_order', 'win_back')),
	CONSTRAINT "email_automations_delay_ck" CHECK("email_automations"."delay_hours" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `email_automations_channel_kind_uq` ON `email_automations` (`channel_id`,`kind`);--> statement-breakpoint
CREATE INDEX `consents_created_idx` ON `consents` (`created_at`);