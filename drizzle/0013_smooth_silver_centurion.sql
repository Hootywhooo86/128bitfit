CREATE TABLE `body_measurements` (
	`id` text PRIMARY KEY NOT NULL,
	`site` text NOT NULL,
	`value` real NOT NULL,
	`unit` text DEFAULT 'in' NOT NULL,
	`measured_at` integer NOT NULL,
	`note` text
);
