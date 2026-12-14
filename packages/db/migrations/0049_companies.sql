CREATE TABLE `companies` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`name` text NOT NULL,
	`tax_id` text,
	`tax_id_type` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`payment_terms_days` integer,
	`version` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "companies_status_ck" CHECK("companies"."status" IN ('pending', 'approved', 'suspended')),
	CONSTRAINT "companies_payment_terms_ck" CHECK("companies"."payment_terms_days" IS NULL OR ("companies"."payment_terms_days" >= 0 AND "companies"."payment_terms_days" <= 3650))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `companies_public_id_uq` ON `companies` (`public_id`);--> statement-breakpoint
CREATE INDEX `companies_created_idx` ON `companies` (`created_at`);--> statement-breakpoint
CREATE TABLE `company_members` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`company_id` integer NOT NULL,
	`customer_id` integer NOT NULL,
	`role` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "company_members_role_ck" CHECK("company_members"."role" IN ('admin', 'buyer', 'approver', 'viewer'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `company_members_public_id_uq` ON `company_members` (`public_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `company_members_company_customer_uq` ON `company_members` (`company_id`,`customer_id`);--> statement-breakpoint
CREATE INDEX `company_members_customer_idx` ON `company_members` (`customer_id`);