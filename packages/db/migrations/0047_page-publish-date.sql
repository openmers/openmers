ALTER TABLE `pages` ADD `published_at` integer;--> statement-breakpoint
UPDATE `pages` SET `published_at` = `created_at` WHERE `status` = 'published';
