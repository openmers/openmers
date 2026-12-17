CREATE TABLE `agent_runs` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`agent_id` integer NOT NULL,
	`trigger` text NOT NULL,
	`period_key` text,
	`status` text NOT NULL,
	`session_id` integer,
	`summary` text,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	FOREIGN KEY (`agent_id`) REFERENCES `agents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `agent_sessions`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "agent_runs_trigger_ck" CHECK("agent_runs"."trigger" IN ('manual', 'schedule', 'event')),
	CONSTRAINT "agent_runs_status_ck" CHECK("agent_runs"."status" IN ('running', 'done', 'failed', 'awaiting_approval'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `agent_runs_public_id_uq` ON `agent_runs` (`public_id`);--> statement-breakpoint
CREATE INDEX `agent_runs_agent_idx` ON `agent_runs` (`agent_id`,`started_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `agent_runs_agent_period_uq` ON `agent_runs` (`agent_id`,`period_key`) WHERE "agent_runs"."period_key" IS NOT NULL;--> statement-breakpoint
CREATE TABLE `agents` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`channel_id` integer NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`source` text NOT NULL,
	`template_key` text,
	`trigger_kind` text NOT NULL,
	`cron` text,
	`event` text,
	`instructions` text NOT NULL,
	`allowed_tools` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`created_by` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "agents_category_ck" CHECK("agents"."category" IN ('Storefront', 'Content', 'Email', 'Growth', 'Operations', 'Reports', 'Research', 'Support')),
	CONSTRAINT "agents_source_ck" CHECK("agents"."source" IN ('template', 'custom')),
	CONSTRAINT "agents_trigger_kind_ck" CHECK("agents"."trigger_kind" IN ('schedule', 'event', 'manual')),
	CONSTRAINT "agents_instructions_length_ck" CHECK(length("agents"."instructions") >= 1 AND length("agents"."instructions") <= 4000),
	CONSTRAINT "agents_allowed_tools_ck" CHECK(json_type("agents"."allowed_tools") = 'array'),
	CONSTRAINT "agents_trigger_fields_ck" CHECK(("agents"."trigger_kind" = 'schedule' AND "agents"."cron" IS NOT NULL AND "agents"."event" IS NULL) OR ("agents"."trigger_kind" = 'event' AND "agents"."event" IS NOT NULL AND "agents"."cron" IS NULL) OR ("agents"."trigger_kind" = 'manual' AND "agents"."cron" IS NULL AND "agents"."event" IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `agents_public_id_uq` ON `agents` (`public_id`);--> statement-breakpoint
CREATE INDEX `agents_channel_idx` ON `agents` (`channel_id`,`created_at`);