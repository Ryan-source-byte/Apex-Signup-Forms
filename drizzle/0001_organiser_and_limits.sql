CREATE TABLE `organiser` (
	`slot` integer PRIMARY KEY NOT NULL,
	`subject_hash` text NOT NULL,
	CONSTRAINT "single_organiser" CHECK("organiser"."slot" = 1)
);
--> statement-breakpoint
CREATE TABLE `submission_windows` (
	`event_id` text PRIMARY KEY NOT NULL,
	`minute` integer NOT NULL,
	`attempts` integer NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade
);
