import { getDoc } from '../firestore.js';

// Initialize SQL tables on first request
export async function initializeTables(agent) {
	try {
		// Create anamnesis table if it doesn't exist
		await agent.sql`
			CREATE TABLE IF NOT EXISTS anamnesis (
				id INTEGER PRIMARY KEY,
				data TEXT NOT NULL,
				completed_at INTEGER NOT NULL
			)
		`;
		// Log only in development
		if (process.env.NODE_ENV !== 'production') {
			console.log('✅ Anamnesis table initialized');
		}
	} catch (error) {
		// Only log if it's not a "table already exists" error
		if (!error.message?.includes('already exists')) {
			console.error('Error initializing tables:', error);
		}
	}
}

// Get anamnesis from SQL
export async function getAnamnesisFromSQL(agent) {
	try {
		const result = await agent.sql`
			SELECT data FROM anamnesis LIMIT 1
		`;
		if (result.length > 0) {
			return JSON.parse(result[0].data);
		}
		return null;
	} catch (error) {
		// If table doesn't exist, it's normal on first run
		if (error.message?.includes('no such table')) {
			return null;
		}
		console.error('Error getting anamnesis from SQL:', error);
		return null;
	}
}

// Save anamnesis to SQL
export async function saveAnamnesisToSQL(agent, anamnesisData) {
	try {
		await initializeTables(agent);
		// Delete any existing anamnesis
		await agent.sql`DELETE FROM anamnesis`;
		// Insert new anamnesis
		await agent.sql`
			INSERT INTO anamnesis (id, data, completed_at)
			VALUES (1, ${JSON.stringify(anamnesisData)}, ${Date.now()})
		`;
	} catch (error) {
		console.error('Error saving anamnesis to SQL:', error);
	}
}

// Check and get anamnesis data
export async function checkAndGetAnamnesis(agent, env) {
	try {
		// Ensure tables exist only once per agent session
		if (!agent.state.sqlTablesInitialized) {
			await initializeTables(agent);
			agent.setState({ sqlTablesInitialized: true });
		}

		// First check SQL
		let anamnesisData = await getAnamnesisFromSQL(agent);

		if (anamnesisData) {
			return { exists: true, completed: true, data: anamnesisData };
		}

		// If not in SQL, check Firestore
		try {
			const userId = agent.name; // Agent name equals user uid
			const firestoreAnamnesis = await getDoc('anamnesis', userId, env);

			if (!firestoreAnamnesis) {
				return { exists: false, completed: false, data: null };
			}

			// If found in Firestore and completed, save to SQL
			if (firestoreAnamnesis.completed) {
				await saveAnamnesisToSQL(agent, firestoreAnamnesis);
			}

			return {
				exists: true,
				completed: firestoreAnamnesis.completed || false,
				data: firestoreAnamnesis,
			};
		} catch (firestoreError) {
			console.error('Error checking anamnesis in Firestore:', firestoreError);
			// If Firestore fails, assume no anamnesis exists
			return { exists: false, completed: false, data: null };
		}
	} catch (error) {
		console.error('Critical error in checkAndGetAnamnesis:', error);
		// Always return a safe default to prevent breaking the chat
		return { exists: false, completed: false, data: null };
	}
}
