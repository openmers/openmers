CREATE TABLE `search_terms` (
	`channel_id` integer NOT NULL,
	`day` text NOT NULL,
	`term` text NOT NULL,
	`searches` integer DEFAULT 1 NOT NULL,
	`misses` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`channel_id`, `day`, `term`),
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action
);
