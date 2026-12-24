ALTER TABLE `catalog_index` ADD `price_was` integer;
--> statement-breakpoint
-- shops that already gave prices before a discount see them without editing every product again
INSERT INTO `outbox` (`public_id`, `kind`, `event`, `payload`, `status`, `attempts`, `priority`, `next_attempt_at`, `dedupe_key`, `created_at`, `updated_at`)
SELECT 'evt_0100pricewas', 'reindex', 'catalog.full_reindex', '{"cursor":0}', 'pending', 0, 3, unixepoch() * 1000, 'catalog:full:0', unixepoch() * 1000, unixepoch() * 1000
WHERE EXISTS (SELECT 1 FROM `prices` WHERE `compare_at_amount` > `amount`)
ON CONFLICT DO NOTHING;
