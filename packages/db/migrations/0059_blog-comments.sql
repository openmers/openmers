CREATE TABLE `blog_comments` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`post_id` integer NOT NULL,
	`author_name` text NOT NULL,
	`author_email` text,
	`body` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "blog_comments_status_ck" CHECK("blog_comments"."status" IN ('pending', 'approved', 'spam', 'rejected'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `blog_comments_public_id_uq` ON `blog_comments` (`public_id`);--> statement-breakpoint
CREATE INDEX `blog_comments_post_idx` ON `blog_comments` (`post_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `blog_comments_queue_idx` ON `blog_comments` (`status`,`created_at`);