CREATE TABLE `agent_memories` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`channel_id` integer NOT NULL,
	`kind` text NOT NULL,
	`content` text NOT NULL,
	`created_by` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "agent_memories_kind_ck" CHECK("agent_memories"."kind" IN ('fact', 'rule', 'note')),
	CONSTRAINT "agent_memories_content_length_ck" CHECK(length("agent_memories"."content") >= 1 AND length("agent_memories"."content") <= 500)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `agent_memories_public_id_uq` ON `agent_memories` (`public_id`);--> statement-breakpoint
CREATE INDEX `agent_memories_channel_idx` ON `agent_memories` (`channel_id`);