import { tool } from 'ai';
import { z } from 'zod';

export function buildExampleTools(agent) {
	const saveNote = tool({
		description: 'Save a simple note to the agent state',
		inputSchema: z.object({
			note: z.string().describe('The note to save'),
			category: z.string().optional().describe('Optional category for the note'),
		}),
		execute: async ({ note, category }) => {
			const notes = Array.isArray(agent.state.notes)
				? [...agent.state.notes, { note, category, timestamp: Date.now() }]
				: [{ note, category, timestamp: Date.now() }];
			agent.setState({ notes });
			return { success: true, message: 'Note saved successfully' };
		},
	});

	const getNotes = tool({
		description: 'Retrieve all saved notes',
		inputSchema: z.object({
			category: z.string().optional().describe('Filter by category'),
		}),
		execute: async ({ category }) => {
			const notes = agent.state.notes || [];
			const filteredNotes = category 
				? notes.filter(note => note.category === category)
				: notes;
			return { notes: filteredNotes };
		},
	});

	return {
		saveNote,
		getNotes,
	};
}