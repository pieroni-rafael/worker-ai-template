// Initialize SQL tables for messages
export async function initializeMessagesTables(agent) {
	try {
		// Create messages table if it doesn't exist
		await agent.sql`
			CREATE TABLE IF NOT EXISTS messages (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				role TEXT NOT NULL,
				content TEXT NOT NULL,
				timestamp INTEGER NOT NULL,
				created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000)
			)
		`;
		
		// Create index for faster queries
		await agent.sql`
			CREATE INDEX IF NOT EXISTS idx_messages_timestamp 
			ON messages(timestamp DESC)
		`;
		
		console.log('✅ Messages table initialized');
		return true;
	} catch (error) {
		// Only log if it's not a "table already exists" error
		if (!error.message?.includes('already exists')) {
			console.error('Error initializing messages table:', error);
		}
		return false;
	}
}

// Save a message to SQL
export async function saveMessageToSQL(agent, message) {
	try {
		// Ensure tables exist
		await initializeMessagesTables(agent);
		
		// Handle different message formats
		let content = '';
		if (message.content) {
			// Old format
			content = typeof message.content === 'string' 
				? message.content 
				: JSON.stringify(message.content);
		} else if (message.parts) {
			// New format with parts
			content = JSON.stringify(message.parts);
		}
		
		const timestamp = message.timestamp || Date.now();
		
		await agent.sql`
			INSERT INTO messages (role, content, timestamp)
			VALUES (${message.role}, ${content}, ${timestamp})
		`;
		
		return true;
	} catch (error) {
		console.error('Error saving message to SQL:', error);
		return false;
	}
}

// Get all messages from SQL
export async function getMessagesFromSQL(agent, limit = 100) {
	try {
		const result = await agent.sql`
			SELECT id, role, content, timestamp 
			FROM messages 
			ORDER BY timestamp ASC 
			LIMIT ${limit}
		`;
		
		return result.map(row => {
			// Try to parse content as JSON first (for parts format)
			let parsedContent;
			try {
				parsedContent = JSON.parse(row.content);
			} catch {
				// If not JSON, it's a plain string
				parsedContent = row.content;
			}
			
			// Return in the format expected by the frontend
			if (Array.isArray(parsedContent)) {
				// Parts format
				return {
					id: `msg-${row.id}`,
					role: row.role,
					parts: parsedContent,
					createdAt: row.timestamp
				};
			} else {
				// Convert old format to parts format
				return {
					id: `msg-${row.id}`,
					role: row.role,
					parts: [{ type: 'text', text: parsedContent }],
					createdAt: row.timestamp
				};
			}
		});
	} catch (error) {
		// If table doesn't exist, it's normal on first run
		if (error.message?.includes('no such table')) {
			return [];
		}
		console.error('Error getting messages from SQL:', error);
		return [];
	}
}

// Get recent messages for context (last N messages)
export async function getRecentMessagesFromSQL(agent, count = 10) {
	try {
		const result = await agent.sql`
			SELECT id, role, content, timestamp 
			FROM messages 
			ORDER BY timestamp DESC 
			LIMIT ${count}
		`;
		
		// Reverse to get chronological order
		return result.reverse().map(row => {
			let parsedContent;
			try {
				parsedContent = JSON.parse(row.content);
			} catch {
				parsedContent = row.content;
			}
			
			if (Array.isArray(parsedContent)) {
				return {
					id: `msg-${row.id}`,
					role: row.role,
					parts: parsedContent,
					createdAt: row.timestamp
				};
			} else {
				return {
					id: `msg-${row.id}`,
					role: row.role,
					parts: [{ type: 'text', text: parsedContent }],
					createdAt: row.timestamp
				};
			}
		});
	} catch (error) {
		if (error.message?.includes('no such table')) {
			return [];
		}
		console.error('Error getting recent messages from SQL:', error);
		return [];
	}
}

// Clear all messages (useful for reset)
export async function clearMessagesFromSQL(agent) {
	try {
		await agent.sql`DELETE FROM messages`;
		console.log('✅ Messages cleared from SQL');
		return true;
	} catch (error) {
		console.error('Error clearing messages:', error);
		return false;
	}
}