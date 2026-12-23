CREATE TABLE `promotion_codes` (
	`id` integer PRIMARY KEY NOT NULL,
	`promotion_id` integer NOT NULL,
	`code` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`promotion_id`) REFERENCES `promotions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_codes_code_uq` ON `promotion_codes` (`code`);--> statement-breakpoint
CREATE INDEX `promotion_codes_promotion_idx` ON `promotion_codes` (`promotion_id`,`id`);--> statement-breakpoint
ALTER TABLE `promotion_usage` ADD `code_id` integer REFERENCES promotion_codes(id);--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_usage_code_uq` ON `promotion_usage` (`code_id`) WHERE "promotion_usage"."code_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE `promotions` ADD `unique_codes` integer DEFAULT false NOT NULL;