ALTER TABLE `draft_orders` ADD `return_id` integer REFERENCES returns(id) ON DELETE set null;--> statement-breakpoint
CREATE UNIQUE INDEX `draft_orders_return_uq` ON `draft_orders` (`return_id`);--> statement-breakpoint
-- orders that cost nothing could not be shipped: they never counted as paid
UPDATE `orders` SET `payment_status` = 'paid' WHERE `payment_status` = 'awaiting' AND `total_gross` = 0 AND `state` <> 'cancelled';