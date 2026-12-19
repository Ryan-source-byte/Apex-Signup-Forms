CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`starts_at` text NOT NULL,
	`deadline` text NOT NULL,
	`time_zone` text NOT NULL,
	`phone_region` text NOT NULL,
	`venue` text NOT NULL,
	`address` text NOT NULL,
	`preparation` text NOT NULL,
	`form` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`closed_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	CONSTRAINT "events_valid_form" CHECK(json_valid("events"."form")),
	CONSTRAINT "events_deadline" CHECK(json_extract("events"."form", '$.kind') <> 'event' OR "events"."deadline" <= "events"."starts_at")
);
--> statement-breakpoint
CREATE TABLE `registrations` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`phone_normalized` text NOT NULL,
	`note` text NOT NULL,
	`response` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`cancelled_at` text,
	`receipt_hash` text,
	`receipt_expires` integer,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "registrations_valid_response" CHECK(json_valid("registrations"."response"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `registrations_active_phone` ON `registrations` (`event_id`,`phone_normalized`) WHERE "registrations"."cancelled_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `registrations_receipt` ON `registrations` (`receipt_hash`);--> statement-breakpoint
CREATE INDEX `registrations_event_created` ON `registrations` (`event_id`,`created_at`,`id`);