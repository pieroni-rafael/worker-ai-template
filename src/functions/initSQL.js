// Initialize all SQL tables for the application
export async function initializeAllTables(agent) {
	try {
		console.log('🔧 Initializing all SQL tables...');
		
		// Messages table (already exists, but ensure it's created)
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
		
		// Anamnesis table (already exists, but ensure it's created)
		await agent.sql`
			CREATE TABLE IF NOT EXISTS anamnesis (
				id INTEGER PRIMARY KEY,
				data TEXT NOT NULL,
				completed_at INTEGER NOT NULL
			)
		`;
		
		// Tasks table
		await agent.sql`
			CREATE TABLE IF NOT EXISTS tasks (
				id TEXT PRIMARY KEY,
				title TEXT NOT NULL,
				description TEXT,
				completed BOOLEAN DEFAULT 0,
				suggested_by_ai BOOLEAN DEFAULT 0,
				priority INTEGER DEFAULT 0,
				created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
				completed_at INTEGER,
				due_date INTEGER
			)
		`;
		
		await agent.sql`
			CREATE INDEX IF NOT EXISTS idx_tasks_created 
			ON tasks(created_at DESC)
		`;
		
		await agent.sql`
			CREATE INDEX IF NOT EXISTS idx_tasks_completed 
			ON tasks(completed)
		`;
		
		// Schedule table (recurring activities)
		await agent.sql`
			CREATE TABLE IF NOT EXISTS schedule (
				id TEXT PRIMARY KEY,
				title TEXT NOT NULL,
				type TEXT,
				time TEXT,
				recurrence_kind TEXT,
				recurrence_days TEXT,
				recurrence_day INTEGER,
				suggested_by_ai INTEGER DEFAULT 0,
				created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000)
			)
		`;
		
		await agent.sql`
			CREATE INDEX IF NOT EXISTS idx_schedule_created 
			ON schedule(created_at DESC)
		`;
		
		// Scheduled therapy sessions
		await agent.sql`
			CREATE TABLE IF NOT EXISTS scheduled_therapy_sessions (
				id TEXT PRIMARY KEY,
				scheduled_for INTEGER NOT NULL,
				duration INTEGER DEFAULT 50,
				notes TEXT,
				status TEXT DEFAULT 'scheduled',
				created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000)
			)
		`;
		
		await agent.sql`
			CREATE INDEX IF NOT EXISTS idx_therapy_scheduled 
			ON scheduled_therapy_sessions(scheduled_for ASC)
		`;
		
		await agent.sql`
			CREATE INDEX IF NOT EXISTS idx_therapy_status 
			ON scheduled_therapy_sessions(status, scheduled_for)
		`;
		
		// Therapy session summaries
		await agent.sql`
			CREATE TABLE IF NOT EXISTS therapy_session_summaries (
				id TEXT PRIMARY KEY,
				session_id TEXT NOT NULL,
				start_time INTEGER NOT NULL,
				end_time INTEGER NOT NULL,
				planned_duration INTEGER,
				actual_duration INTEGER,
				session_notes TEXT,
				next_steps TEXT,
				emotional_state TEXT,
				message_count INTEGER DEFAULT 0,
				completed_at INTEGER NOT NULL,
				week_number INTEGER
			)
		`;
		
		await agent.sql`
			CREATE INDEX IF NOT EXISTS idx_summaries_completed 
			ON therapy_session_summaries(completed_at DESC)
		`;
		
		// Activity completions
		await agent.sql`
			CREATE TABLE IF NOT EXISTS activity_completions (
				id TEXT PRIMARY KEY,
				activity_id TEXT NOT NULL,
				date TEXT NOT NULL,
				completed BOOLEAN DEFAULT 0,
				completed_at INTEGER,
				activity_title TEXT,
				activity_type TEXT,
				created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
				UNIQUE(activity_id, date)
			)
		`;
		
		await agent.sql`
			CREATE INDEX IF NOT EXISTS idx_completions_date 
			ON activity_completions(date DESC)
		`;
		
		await agent.sql`
			CREATE INDEX IF NOT EXISTS idx_completions_activity 
			ON activity_completions(activity_id, date)
		`;
		
		// Acquaintances table (already exists in some agents)
		await agent.sql`
			CREATE TABLE IF NOT EXISTS acquaintances (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				name TEXT NOT NULL,
				relationship TEXT,
				description TEXT,
				emotional_context TEXT,
				created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000)
			)
		`;
		
		await agent.sql`
			CREATE INDEX IF NOT EXISTS idx_acquaintances_name 
			ON acquaintances(name)
		`;
		
		// Reminders table
		await agent.sql`
			CREATE TABLE IF NOT EXISTS reminders (
				id TEXT PRIMARY KEY,
				message TEXT NOT NULL,
				scheduled_for INTEGER NOT NULL,
				delivered BOOLEAN DEFAULT 0,
				created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
				delivered_at INTEGER
			)
		`;
		
		await agent.sql`
			CREATE INDEX IF NOT EXISTS idx_reminders_scheduled 
			ON reminders(scheduled_for, delivered)
		`;
		
		console.log('✅ All SQL tables initialized successfully');
		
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