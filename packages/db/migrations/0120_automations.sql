CREATE TABLE `automation_messages` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`automation_id` integer NOT NULL,
	`position` integer NOT NULL,
	`channel` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`wait_hours` integer NOT NULL,
	`order_number` integer,
	`unless_ordered` integer DEFAULT false NOT NULL,
	`subject` text NOT NULL,
	`preview_text` text DEFAULT '' NOT NULL,
	`blocks` text NOT NULL,
	FOREIGN KEY (`automation_id`) REFERENCES `automations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "automation_messages_wait_ck" CHECK("automation_messages"."wait_hours" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `automation_messages_public_id_uq` ON `automation_messages` (`public_id`);--> statement-breakpoint
CREATE INDEX `automation_messages_automation_idx` ON `automation_messages` (`automation_id`,`position`);--> statement-breakpoint
CREATE TABLE `automation_runs` (
	`id` integer PRIMARY KEY NOT NULL,
	`automation_id` integer NOT NULL,
	`customer_id` integer NOT NULL,
	`anchor` integer NOT NULL,
	`about` text,
	`started_at` integer NOT NULL,
	`step` integer DEFAULT 0 NOT NULL,
	`next_at` integer,
	FOREIGN KEY (`automation_id`) REFERENCES `automations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `automation_runs_start_uq` ON `automation_runs` (`automation_id`,`customer_id`,`anchor`);--> statement-breakpoint
CREATE INDEX `automation_runs_due_idx` ON `automation_runs` (`next_at`);--> statement-breakpoint
CREATE INDEX `automation_runs_customer_idx` ON `automation_runs` (`customer_id`);--> statement-breakpoint
CREATE TABLE `automation_sends` (
	`message_id` integer NOT NULL,
	`run_id` integer NOT NULL,
	`sent_at` integer NOT NULL,
	PRIMARY KEY(`message_id`, `run_id`),
	FOREIGN KEY (`message_id`) REFERENCES `automation_messages`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`run_id`) REFERENCES `automation_runs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `automation_sends_sent_idx` ON `automation_sends` (`message_id`,`sent_at`);--> statement-breakpoint
CREATE TABLE `automations` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`channel_id` integer NOT NULL,
	`name` text NOT NULL,
	`trigger` text NOT NULL,
	`group_id` integer,
	`enabled_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `automations_public_id_uq` ON `automations` (`public_id`);--> statement-breakpoint
CREATE INDEX `automations_channel_idx` ON `automations` (`channel_id`);--> statement-breakpoint
CREATE TABLE `customer_product_views` (
	`customer_id` integer NOT NULL,
	`channel_id` integer NOT NULL,
	`product_id` integer NOT NULL,
	`viewed_at` integer NOT NULL,
	PRIMARY KEY(`customer_id`, `channel_id`),
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `customer_product_views_viewed_idx` ON `customer_product_views` (`channel_id`,`viewed_at`);--> statement-breakpoint
INSERT INTO `automations` (`id`, `public_id`, `channel_id`, `name`, `trigger`, `enabled_at`, `created_at`, `updated_at`)
SELECT e.`id`, 'aut_' || substr(hex(randomblob(8)), 1, 10), e.`channel_id`,
	CASE WHEN c.`default_lang` LIKE 'tr%' THEN CASE e.`kind`
		WHEN 'welcome' THEN 'Yeni aboneleri karşıla' WHEN 'first_order' THEN 'İlk siparişe teşekkür et'
		WHEN 'second_order' THEN 'İkinci siparişe davet et' ELSE 'Müşterileri geri kazan' END
	ELSE CASE e.`kind`
		WHEN 'welcome' THEN 'Welcome new subscribers' WHEN 'first_order' THEN 'Thank customers for their first order'
		WHEN 'second_order' THEN 'Invite customers to a second order' ELSE 'Win customers back' END END,
	CASE e.`kind` WHEN 'welcome' THEN 'subscribed' ELSE 'order_placed' END,
	e.`enabled_at`, e.`created_at`, e.`updated_at`
FROM `email_automations` e JOIN `channels` c ON c.`id` = e.`channel_id`;
--> statement-breakpoint
INSERT INTO `automation_messages` (`public_id`, `automation_id`, `position`, `channel`, `wait_hours`, `order_number`, `unless_ordered`, `subject`, `blocks`)
SELECT 'aum_' || substr(hex(randomblob(8)), 1, 10), `id`, 0, 'email', `delay_hours`,
	CASE WHEN `kind` IN ('first_order', 'second_order') THEN 1 END,
	`kind` IN ('second_order', 'win_back'), `subject`,
	json_array(json_object('type', 'text', 'html', `body`))
FROM `email_automations`;
--> statement-breakpoint
INSERT OR IGNORE INTO `automation_runs` (`automation_id`, `customer_id`, `anchor`, `started_at`, `step`)
SELECT s.`automation_id`, s.`customer_id`,
	CASE WHEN e.`kind` IN ('first_order', 'second_order') THEN coalesce((SELECT min(o.`placed_at`) FROM `orders` o
		WHERE o.`customer_id` = s.`customer_id` AND o.`channel_id` = e.`channel_id` AND o.`state` <> 'cancelled'), 0)
	ELSE s.`anchor` END, s.`created_at`, 1
FROM `email_automation_sends` s JOIN `email_automations` e ON e.`id` = s.`automation_id`;
--> statement-breakpoint
INSERT INTO `automation_sends` (`message_id`, `run_id`, `sent_at`)
SELECT m.`id`, r.`id`, r.`started_at` FROM `automation_runs` r JOIN `automation_messages` m ON m.`automation_id` = r.`automation_id`;
--> statement-breakpoint
INSERT INTO `automations` (`public_id`, `channel_id`, `name`, `trigger`, `enabled_at`, `created_at`, `updated_at`)
SELECT 'aut_' || substr(hex(randomblob(8)), 1, 10), c.`id`,
	CASE WHEN c.`default_lang` LIKE 'tr%' THEN 'Terk edilen sepeti hatırlat' ELSE 'Remind of an abandoned cart' END,
	'cart_abandoned', s.`updated_at`, s.`updated_at`, s.`updated_at`
FROM `channels` c JOIN `settings` s ON s.`id` = (SELECT x.`id` FROM `settings` x
	WHERE x.`key` = 'cart.abandonedReminder.enabled' AND ((x.`scope` = 'channel' AND x.`scope_id` = c.`id`) OR x.`scope` = 'global')
	ORDER BY x.`scope` = 'global' LIMIT 1)
WHERE s.`value` = 'true';
--> statement-breakpoint
INSERT INTO `automation_messages` (`public_id`, `automation_id`, `position`, `channel`, `wait_hours`, `subject`, `blocks`)
SELECT 'aum_' || substr(hex(randomblob(8)), 1, 10), a.`id`, 0, 'email',
	coalesce((SELECT CAST(x.`value` AS integer) FROM `settings` x
		WHERE x.`key` = 'cart.abandonedReminder.delayHours' AND ((x.`scope` = 'channel' AND x.`scope_id` = a.`channel_id`) OR x.`scope` = 'global')
		ORDER BY x.`scope` = 'global' LIMIT 1), 24),
	CASE WHEN c.`default_lang` LIKE 'tr%' THEN 'Sepetinde ürün kaldı' ELSE 'You left something in your cart' END,
	json_array(
		json_object('type', 'text', 'html', CASE WHEN c.`default_lang` LIKE 'tr%'
			THEN '<h2>Sepetin seni bekliyor</h2><p>Seçtiğin ürünler hâlâ burada.</p>'
			ELSE '<h2>Your cart is waiting</h2><p>What you picked is still here.</p>' END),
		json_object('type', 'cart'),
		json_object('type', 'button', 'label', CASE WHEN c.`default_lang` LIKE 'tr%' THEN 'Sepete git' ELSE 'View your cart' END, 'url', '/cart'))
FROM `automations` a JOIN `channels` c ON c.`id` = a.`channel_id` WHERE a.`trigger` = 'cart_abandoned';
--> statement-breakpoint
DELETE FROM `settings` WHERE `key` = 'cart.abandonedReminder.enabled';
