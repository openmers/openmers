-- Telegram only tells the owner about new orders now: what was written for customers there becomes
-- an e-mail that does not go out by itself.
UPDATE `email_campaigns` SET `message_channel` = 'email', `stopped_at` = CASE WHEN `status` = 'queued' THEN coalesce(`stopped_at`, `updated_at`) ELSE `stopped_at` END WHERE `message_channel` = 'telegram';--> statement-breakpoint
UPDATE `automation_messages` SET `channel` = 'email', `active` = 0 WHERE `channel` = 'telegram';--> statement-breakpoint
UPDATE `message_templates` SET `channel` = 'email' WHERE `channel` = 'telegram';
