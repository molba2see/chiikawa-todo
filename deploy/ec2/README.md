# EC2 deployment

The React interface and SQLite API run on EC2 with Node.js 24. Caddy serves HTTPS and the Node process binds only to loopback. Sites remains a private ChatGPT sign-in bridge and exposes the existing assistant tools; all task operations are forwarded to EC2 after cutover.

Build: `node node_modules/vite/bin/vite.js build --config deploy/ec2/vite.config.mjs`.

Runtime environment: `PUBLIC_ORIGIN`, `LOGIN_ORIGIN`, `BRIDGE_SECRET` (secret shared with the private login bridge), `DB_PATH`, `PORT`. Never commit the environment file or database.

The EC2 database is separate from the original D1 database. Import a current snapshot into the empty SQLite database before switching the bridge. Keep D1 as the pre-migration backup. The backup systemd timer retains seven daily local SQLite snapshots; these remain on the EC2 volume and do not protect against volume loss.

EC2 uses Free Plan credits rather than perpetual free compute. Check AWS Billing before the free plan expires. No paid-plan upgrade is part of this deployment.


Completion reactions: tasks.reaction stores a nullable sticker ID (chi/hachi/momonga/usa, 01 through 10). The additive EC2 migration preserves older tasks and starts them with no reaction. Undoing completion clears the reaction. The static sticker wall is replaced by an optional dialog after completion; completed tasks can reopen it to change or remove a reaction.

Friend agents: `/api/agents/*` requires the owner's browser session, and mutations require the exact application Origin. FactChat credentials are set through the app and stored in `ai-config.json` next to the database (or `AI_CONFIG_PATH`), mode 0600. They are never returned through the API. The provider is restricted to the official Mindlogic gateway. Model discovery validates access before saving a connection. Use a model supporting strict JSON schema outputs.

The organizer makes one routing request and one independent request per assigned specialist (at most two specialists concurrently). Each run uses 2–6 model requests. Planning is serialized and limited to 30 runs per hour. Failed planning does not create tasks. Reviewed plans expire after 24 hours; applying a plan creates owned folders and tasks in a single transaction, skips identical active titles with the same folder and planned date, and safely returns the previous result on retries. Folder owners are unique and editable; changing an owner does not reclassify existing tasks. FactChat integration tests use injected HTTP fixtures; a live provider check requires the owner's key.
