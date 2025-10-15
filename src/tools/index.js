// Tool modules
import { buildMemoryTools } from './memory.js';
import { buildAnamnesisTools } from './anamnesis.js';
import { buildTaskTools } from './tasks.js';
import { buildAcquaintanceTools } from './acquaintances.js';
import { buildReminderTools } from './reminders.js';
import { buildTherapySessionTools } from './therapy-sessions.js';

// Returns tool definitions bound to a specific agent instance
export function buildTools(agent) {
	// Build each tool category
	const memoryTools = buildMemoryTools(agent);
	const anamnesisTools = buildAnamnesisTools(agent);
	const taskTools = buildTaskTools(agent);
	const acquaintanceTools = buildAcquaintanceTools(agent);
	const reminderTools = buildReminderTools(agent);
	const therapySessionTools = buildTherapySessionTools(agent);

	// Return combined tools object
	return {
		...memoryTools,
		...anamnesisTools,
		...taskTools,
		...acquaintanceTools,
		...reminderTools,
		...therapySessionTools,
	};
}
