ALTER TABLE tasks ADD COLUMN sortOrder INTEGER NOT NULL DEFAULT 0;
WITH ranked AS (SELECT id,ROW_NUMBER() OVER (ORDER BY createdAt,id)-1 AS pos FROM tasks) UPDATE tasks SET sortOrder=(SELECT pos FROM ranked WHERE ranked.id=tasks.id);
UPDATE tasks SET scheduledFor=date('now','+9 hours') WHERE scheduledFor IS NULL AND done=0 AND deletedAt IS NULL;
