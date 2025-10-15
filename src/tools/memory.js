import { tool } from 'ai';
import { z } from 'zod';

export function buildMemoryTools(agent) {
	const saveToMemory = tool({
		description: 'Save long-term user memory or insight',
		inputSchema: z.object({
			context: z.string().describe('Relevant information to store for future sessions'),
		}),
		execute: async ({ context }) => {
			const memories = Array.isArray(agent.state.memories)
				? [...agent.state.memories, { context, at: Date.now() }]
				: [{ context, at: Date.now() }];
			agent.setState({ memories });
			return { saved: true };
		},
	});

	return {
		saveToMemory,
	};
}
