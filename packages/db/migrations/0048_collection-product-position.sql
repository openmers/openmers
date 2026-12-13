ALTER TABLE `collection_variants` ADD `position` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `catalog_index_collections` ADD `position` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `catalog_index_collections_position_idx` ON `catalog_index_collections` (`channel_id`,`collection_id`,`position`,`variant_id`);