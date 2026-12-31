CREATE TABLE `systems` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace` text NOT NULL,
	`name_key` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`updated` integer NOT NULL,
	`record` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `workspace_system_name` ON `systems` (`workspace`,`name_key`);