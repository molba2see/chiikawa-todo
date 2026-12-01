ALTER TABLE folders ADD COLUMN questType TEXT NOT NULL DEFAULT 'general';
UPDATE folders SET questType=COALESCE((SELECT questType FROM agent_profiles WHERE agent_profiles.id=folders.agentId AND deletedAt IS NULL),(SELECT questType FROM tasks WHERE folderId=folders.id GROUP BY questType ORDER BY COUNT(*) DESC,questType LIMIT 1),'general');
UPDATE tasks SET questType=COALESCE((SELECT questType FROM folders WHERE folders.id=tasks.folderId),'general');
