ALTER TABLE folders ADD COLUMN agentId TEXT DEFAULT NULL;
CREATE UNIQUE INDEX folders_agent_owner ON folders(agentId);
CREATE TABLE agent_plans(id TEXT PRIMARY KEY,preview TEXT NOT NULL,createdAt TEXT NOT NULL,appliedAt TEXT,result TEXT);
