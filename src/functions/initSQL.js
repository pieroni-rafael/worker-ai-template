// Initialize basic SQL tables for the application
export async function initializeAllTables(agent) {
	try {
		console.log('🔧 Initializing SQL tables...');
		
		// Messages table - store conversation history
		await agent.sql`
			CREATE TABLE IF NOT EXISTS messages (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				role TEXT NOT NULL,
				content TEXT NOT NULL,
				timestamp INTEGER NOT NULL,
				created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000)
			)
		`;
		
		await agent.sql`
			CREATE INDEX IF NOT EXISTS idx_messages_timestamp 
			ON messages(timestamp DESC)
		`;
		
		// User data table - store simple user information and preferences
		await agent.sql`
			CREATE TABLE IF NOT EXISTS user_data (
				id INTEGER PRIMARY KEY,
				key TEXT NOT NULL UNIQUE,
				value TEXT NOT NULL,
				created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
				updated_at INTEGER DEFAULT (strftime('%s', 'now') * 1000)
			)
		`;
		
		await agent.sql`
			CREATE INDEX IF NOT EXISTS idx_user_data_key 
			ON user_data(key)
		`;
		
		// Notes table - simple note storage
		await agent.sql`
			CREATE TABLE IF NOT EXISTS notes (
				id TEXT PRIMARY KEY,
				note TEXT NOT NULL,
				category TEXT,
				created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000)
			)
		`;
		
		await agent.sql`
			CREATE INDEX IF NOT EXISTS idx_notes_created 
			ON notes(created_at DESC)
		`;
		
		await agent.sql`
			CREATE INDEX IF NOT EXISTS idx_notes_category 
			ON notes(category)
		`;
		
		console.log('✅ SQL tables initialized successfully');
		
		// Mark that tables have been initialized
		agent.setState({ sqlTablesInitialized: true });
		
		return true;
	} catch (error) {
		// Only log if it's not an "already exists" error
		if (!error.message?.includes('already exists')) {
			console.error('❌ Error initializing SQL tables:', error);
		}
		return false;
	}
}

// Helper function to ensure tables exist before any operation
export async function ensureTablesExist(agent) {
	if (!agent.state.sqlTablesInitialized) {
		await initializeAllTables(agent);
	}
}