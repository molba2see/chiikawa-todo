ALTER TABLE `tasks` ADD `scheduled_for` text;--> statement-breakpoint
ALTER TABLE `tasks` ADD `completed_at` text;
--> statement-breakpoint
UPDATE tasks SET scheduled_for=due WHERE due IS NOT NULL;
