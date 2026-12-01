ALTER TABLE `tasks` ADD `sort_order` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
WITH ranked AS (SELECT id,ROW_NUMBER() OVER (ORDER BY created_at,id)-1 AS pos FROM tasks) UPDATE tasks SET sort_order=(SELECT pos FROM ranked WHERE ranked.id=tasks.id);
--> statement-breakpoint
UPDATE tasks SET scheduled_for=date('now','+9 hours') WHERE scheduled_for IS NULL AND done=0 AND deleted_at IS NULL;
