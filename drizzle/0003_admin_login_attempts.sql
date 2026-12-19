CREATE TABLE `login_attempts` (
	`bucket` text PRIMARY KEY NOT NULL,
	`minute` integer NOT NULL,
	`attempts` integer NOT NULL
);
