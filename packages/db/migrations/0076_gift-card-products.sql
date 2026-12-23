ALTER TABLE `product_variants` ADD `gift_card` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `gift_cards` ADD `order_line_id` integer REFERENCES order_lines(id);--> statement-breakpoint
ALTER TABLE `gift_cards` ADD `position` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `gift_cards_order_line_uq` ON `gift_cards` (`order_line_id`,`position`) WHERE "gift_cards"."order_line_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE `order_lines` ADD `gift_card` integer DEFAULT false NOT NULL;