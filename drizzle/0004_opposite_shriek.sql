ALTER TABLE `folders` ADD `agent_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `folders_agent_id_unique` ON `folders` (`agent_id`);