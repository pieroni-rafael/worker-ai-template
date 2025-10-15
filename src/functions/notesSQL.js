import { ensureTablesExist } from './initSQL.js';

// Save a note to SQL
export async function saveNoteToSQL(agent, { note, category = null }) {
	try {
		await ensureTablesExist(agent);
		
		const id = `note-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
		
		await agent.sql`
			INSERT INTO notes (id, note, category)
			VALUES (${id}, ${note}, ${category})
		`;
		
		return { success: true, id };
	} catch (error) {
		console.error('Error saving note to SQL:', error);
		return { success: false, error: error.message };
	}
}

// Get notes from SQL
export async function getNotesFromSQL(agent, { category = null, limit = 50 } = {}) {
	try {
		await ensureTablesExist(agent);
		
		let query;
		if (category) {
			query = agent.sql`
				SELECT id, note, category, created_at 
				FROM notes 
				WHERE category = ${category}
				ORDER BY created_at DESC 
				LIMIT ${limit}
			`;
		} else {
			query = agent.sql`
				SELECT id, note, category, created_at 
				FROM notes 
				ORDER BY created_at DESC 
				LIMIT ${limit}
			`;
		}
		
		const result = await query;
		
		return result.map(row => ({
			id: row.id,
			note: row.note,
			category: row.category,
			createdAt: row.created_at
		}));
	} catch (error) {
		if (error.message?.includes('no such table')) {
			return [];
		}
		console.error('Error getting notes from SQL:', error);
		return [];
	}
}

// Delete a note from SQL
export async function deleteNoteFromSQL(agent, noteId) {
	try {
		await ensureTablesExist(agent);
		
		const result = await agent.sql`
			DELETE FROM notes WHERE id = ${noteId}
		`;
		
		return { success: true, deleted: result.changes > 0 };
	} catch (error) {
		console.error('Error deleting note from SQL:', error);
		return { success: false, error: error.message };
	}
}

// Save user data (key-value pairs)
export async function saveUserData(agent, key, value) {
	try {
		await ensureTablesExist(agent);
		
		const now = Date.now();
		
		await agent.sql`
			INSERT OR REPLACE INTO user_data (key, value, created_at, updated_at)
			VALUES (${key}, ${value}, 
				COALESCE((SELECT created_at FROM user_data WHERE key = ${key}), ${now}),
				${now}
			)
		`;
		
		return { success: true };
	} catch (error) {
		console.error('Error saving user data:', error);
		return { success: false, error: error.message };
	}
}

// Get user data by key
export async function getUserData(agent, key) {
	try {
		await ensureTablesExist(agent);
		
		const result = await agent.sql`
			SELECT value FROM user_data WHERE key = ${key}
		`;
		
		return result.length > 0 ? result[0].value : null;
	} catch (error) {
		if (error.message?.includes('no such table')) {
			return null;
		}
		console.error('Error getting user data:', error);
		return null;
	}
}