// Tool modules
import { buildMemoryTools } from './memory.js';
import { buildExampleTools } from './example.js';

// Returns tool definitions bound to a specific agent instance
export function buildTools(agent) {
	// Build each tool category
	const memoryTools = buildMemoryTools(agent);
	const exampleTools = buildExampleTools(agent);

	// Return combined tools object
	return {
		...memoryTools,
		...exampleTools,
	};
}
