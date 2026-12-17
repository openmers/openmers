CREATE TABLE `email_campaigns` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`name` text NOT NULL,
	`subject` text NOT NULL,
	`body` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`recipient_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "email_campaigns_status_ck" CHECK("email_campaigns"."status" IN ('draft', 'queued', 'sent')),
	CONSTRAINT "email_campaigns_name_ck" CHECK(length("email_campaigns"."name") > 0),
	CONSTRAINT "email_campaigns_subject_ck" CHECK(length("email_campaigns"."subject") > 0),
	CONSTRAINT "email_campaigns_body_ck" CHECK(length("email_campaigns"."body") > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `email_campaigns_public_id_uq` ON `email_campaigns` (`public_id`);--> statement-breakpoint
CREATE INDEX `email_campaigns_status_idx` ON `email_campaigns` (`status`);