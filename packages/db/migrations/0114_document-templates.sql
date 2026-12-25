CREATE TABLE `document_templates` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`channel_id` integer NOT NULL,
	`kind` text NOT NULL,
	`name` text,
	`html` text,
	`fields` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "document_templates_kind_ck" CHECK("document_templates"."kind" IN ('pick_list', 'packing_slip', 'order_summary', 'delivery_note', 'custom')),
	CONSTRAINT "document_templates_content_ck" CHECK(("document_templates"."html" IS NULL) = ("document_templates"."kind" = 'pick_list') AND ("document_templates"."fields" IS NULL) = ("document_templates"."kind" <> 'pick_list')),
	CONSTRAINT "document_templates_name_ck" CHECK(("document_templates"."name" IS NULL) = ("document_templates"."kind" <> 'custom'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `document_templates_public_id_uq` ON `document_templates` (`public_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `document_templates_builtin_uq` ON `document_templates` (`channel_id`,`kind`) WHERE "document_templates"."kind" <> 'custom';