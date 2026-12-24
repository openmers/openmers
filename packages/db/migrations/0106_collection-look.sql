ALTER TABLE `collections` ADD `image_media_id` integer REFERENCES media(id);--> statement-breakpoint
ALTER TABLE `collections` ADD `default_sort` text DEFAULT 'default' NOT NULL;