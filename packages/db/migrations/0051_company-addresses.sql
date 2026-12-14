CREATE TABLE `company_addresses` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`company_id` integer NOT NULL,
	`type` text NOT NULL,
	`label` text,
	`contact_name` text,
	`address_line1` text NOT NULL,
	`address_line2` text,
	`city` text NOT NULL,
	`region` text,
	`district` text,
	`postal_code` text,
	`country` text NOT NULL,
	`phone` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "company_addresses_type_ck" CHECK("company_addresses"."type" IN ('shipping', 'billing')),
	CONSTRAINT "company_addresses_country_ck" CHECK(length("company_addresses"."country") = 2)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `company_addresses_public_id_uq` ON `company_addresses` (`public_id`);--> statement-breakpoint
CREATE INDEX `company_addresses_company_idx` ON `company_addresses` (`company_id`);