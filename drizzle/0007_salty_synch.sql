ALTER TABLE `folders` ADD `quest_type` text DEFAULT 'general' NOT NULL;
--> statement-breakpoint
UPDATE folders SET quest_type=COALESCE((SELECT quest_type FROM tasks WHERE folder_id=folders.id GROUP BY quest_type ORDER BY COUNT(*) DESC,quest_type LIMIT 1),'general');
--> statement-breakpoint
UPDATE tasks SET quest_type=COALESCE((SELECT quest_type FROM folders WHERE folders.id=tasks.folder_id),'general');
