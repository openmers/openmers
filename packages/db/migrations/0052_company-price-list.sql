ALTER TABLE `companies` ADD `price_list_id` integer REFERENCES price_lists(id);--> statement-breakpoint
CREATE INDEX `companies_price_list_idx` ON `companies` (`price_list_id`);