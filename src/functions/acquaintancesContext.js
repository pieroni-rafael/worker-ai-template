// Get acquaintances for context (can be used to enrich prompts with relationship context)
export async function getAcquaintancesContext(agent) {
	try {
		// First ensure table exists
		await agent.sql`
			CREATE TABLE IF NOT EXISTS acquaintances (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				name TEXT NOT NULL,
				normalized_name TEXT NOT NULL,
				relationship TEXT NOT NULL,
				normalized_relationship TEXT NOT NULL,
				notes TEXT NOT NULL,
				first_mentioned INTEGER NOT NULL,
				last_updated INTEGER NOT NULL,
				UNIQUE(normalized_name, normalized_relationship)
			)
		`;

		const acquaintances = await agent.sql`
			SELECT name, relationship, notes
			FROM acquaintances
			ORDER BY last_updated DESC
			LIMIT 15
		`;

		if (acquaintances.length === 0) {
			return '';
		}

		// Get most recent notes (last entry) for each person
		const context = acquaintances
			.map((person) => {
				const latestNote = person.notes
					.split('\n\n')
					.pop()
					.replace(/^\[\d{2}\/\d{2}\/\d{4}\]\s*/, '');
				return `${person.name} (${person.relationship}): ${latestNote}`;
			})
			.join('\n');

		return `\n== PESSOAS CONHECIDAS ==\nEstas são pessoas que o usuário já mencionou em conversas anteriores. Use essas informações para personalizar suas respostas e fazer conexões relevantes:\n${context}\n\nDica: Se o usuário mencionar "meu pai", "meu sócio", etc., use a ferramenta findPersonByReference para encontrar a pessoa específica.\n`;
	} catch (error) {
		// Silently fail if any SQL error
		return '';
	}
}
