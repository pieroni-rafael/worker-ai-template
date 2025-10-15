import { tool } from 'ai';
import { z } from 'zod';
import { generateId } from '../utils.js';
import { 
	addTask, 
	getTasks, 
	getActiveTasks,
	getCompletedTasks
} from '../functions/tasksSQL.js';
import { 
	addScheduleItem, 
	getScheduleItems 
} from '../functions/scheduleSQL.js';

export function buildTaskTools(agent) {

	const recurrenceSchema = z.discriminatedUnion('kind', [
		z.object({ kind: z.literal('none') }),
		z.object({ kind: z.literal('daily') }),
		z.object({ kind: z.literal('weekly'), days: z.array(z.number().min(0).max(6)) }),
		z.object({ kind: z.literal('monthly'), day: z.number().min(1).max(31) }),
	]);

	const createTask = tool({
		description: 'Create a healing task for the current user',
		inputSchema: z.object({
			title: z.string().describe('Task title'),
			description: z.string().describe('Task detailed description'),
			due: z.string().describe('Due date string e.g. P+1w'),
			userRequested: z.boolean().default(false).describe('True if user explicitly requested this task, false if AI suggested it'),
		}),
		execute: async ({ title, description, due, userRequested = false }) => {
			try {
				const task = {
					id: generateId(),
					title,
					description,
					dueDate: due,
					suggestedByAi: !userRequested,
					priority: userRequested ? 1 : 0,
				};

				// Save to SQL
				const result = await addTask(agent, task);
				
				if (!result.success) {
					throw new Error(result.error);
				}

				return {
					success: true,
					task: { ...task, id: result.id },
				};
			} catch (error) {
				console.error('Failed to create task:', error);
				return {
					success: false,
					error: error.message,
				};
			}
		},
	});

	const createScheduleActivity = tool({
		description: 'Schedule a wellness activity (one-time or recurring). IMPORTANT for weekly recurrence: days array uses 0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday. Example: "every Wednesday" = days:[3], "Monday and Friday" = days:[1,5]',
		inputSchema: z.object({
			title: z.string(),
			time: z.string().regex(/^\d{2}:\d{2}$/),
			type: z.enum(['therapy', 'meditation', 'exercise', 'sleep', 'other']).optional(),
			recurrence: recurrenceSchema.describe('For weekly: use days:[3] for Wednesday, days:[1,5] for Monday+Friday. Days: 0=Sun,1=Mon,2=Tue,3=Wed,4=Thu,5=Fri,6=Sat'),
			userRequested: z.boolean().default(false).describe('True if user explicitly requested this activity, false if AI suggested it'),
		}),
		execute: async ({ title, time, type = 'other', recurrence, userRequested = false }) => {
			try {
				const activity = {
					id: generateId(),
					title,
					time,
					type,
					recurrence,
					suggestedByAi: !userRequested,
				};

				// Save to SQL
				const result = await addScheduleItem(agent, activity);
				
				if (!result.success) {
					throw new Error(result.error);
				}

				return {
					success: true,
					activity: { ...activity, id: result.id },
				};
			} catch (error) {
				console.error('Failed to create schedule activity:', error);
				return {
					success: false,
					error: error.message,
				};
			}
		},
	});

	const checkWeeklyAiSuggestionLimits = tool({
		description: 'Check if AI can suggest new tasks or activities this week based on weekly limits (1 task + 1 activity per week)',
		inputSchema: z.object({}),
		execute: async () => {
			try {
				// Calculate start of current week (Monday)
				const now = new Date();
				const dayOfWeek = now.getDay();
				const monday = new Date(now);
				monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
				monday.setHours(0, 0, 0, 0);
				const weekStart = monday.getTime();

				// Get all tasks to check AI-suggested ones this week
				const allTasks = await getTasks(agent);
				const tasksThisWeek = allTasks.filter(task => 
					task.suggested_by_ai === 1 && 
					task.created_at >= weekStart
				);

				// Get all schedule items to check AI-suggested ones this week
				const allActivities = await getScheduleItems(agent);
				const activitiesThisWeek = allActivities.filter(activity => 
					activity.suggested_by_ai === 1 && 
					activity.created_at >= weekStart
				);

				const canSuggestTask = tasksThisWeek.length === 0;
				const canSuggestActivity = activitiesThisWeek.length === 0;

				return {
					success: true,
					canSuggestTask,
					canSuggestActivity,
					tasksThisWeek: tasksThisWeek.length,
					activitiesThisWeek: activitiesThisWeek.length,
					weekStart: monday.toLocaleDateString('pt-BR'),
				};
			} catch (error) {
				console.error('Failed to check weekly AI suggestion limits:', error);
				return {
					success: false,
					error: error.message,
				};
			}
		},
	});

	const getUserTasks = tool({
		description: 'Get existing tasks for the user to avoid creating duplicates and check what tasks already exist',
		inputSchema: z.object({
			completed: z.boolean().optional().describe('Filter by completion status (true = completed, false = pending, undefined = all)'),
			limit: z.number().default(20).describe('Maximum number of tasks to return'),
		}),
		execute: async ({ completed, limit = 20 }) => {
			try {
				let tasks;
				
				// Get tasks based on completion status
				if (completed === true) {
					tasks = await getCompletedTasks(agent);
				} else if (completed === false) {
					tasks = await getActiveTasks(agent);
				} else {
					tasks = await getTasks(agent);
				}

				// Limit the results
				tasks = tasks.slice(0, limit);

				// Format for display
				const formattedTasks = tasks.map((task) => ({
					id: task.id,
					title: task.title,
					description: task.description,
					due: task.due_date,
					completed: task.completed === 1,
					createdAt: new Date(task.created_at).toLocaleDateString('pt-BR'),
				}));

				return {
					success: true,
					tasks: formattedTasks,
					count: formattedTasks.length,
				};
			} catch (error) {
				console.error('Failed to get user tasks:', error);
				return {
					success: false,
					error: error.message,
				};
			}
		},
	});

	const getUserScheduledActivities = tool({
		description: 'Get existing scheduled activities for the user to avoid creating duplicates and check what activities already exist',
		inputSchema: z.object({
			type: z.enum(['therapy', 'meditation', 'exercise', 'sleep', 'other']).optional().describe('Filter by activity type'),
			limit: z.number().default(20).describe('Maximum number of activities to return'),
		}),
		execute: async ({ type, limit = 20 }) => {
			try {
				// Get all schedule items
				let activities = await getScheduleItems(agent);
				
				// Filter by type if specified
				if (type) {
					activities = activities.filter(activity => activity.type === type);
				}
				
				// Limit the results
				activities = activities.slice(0, limit);

				// Format for display
				const formattedActivities = activities.map((activity) => ({
					id: activity.id,
					title: activity.title,
					time: activity.time,
					type: activity.type,
					recurrence: {
						kind: activity.recurrence_kind,
						days: activity.recurrence_days ? JSON.parse(activity.recurrence_days) : undefined,
						day: activity.recurrence_day,
					},
					createdAt: new Date(activity.created_at).toLocaleDateString('pt-BR'),
				}));

				return {
					success: true,
					activities: formattedActivities,
					count: formattedActivities.length,
				};
			} catch (error) {
				console.error('Failed to get user scheduled activities:', error);
				return {
					success: false,
					error: error.message,
				};
			}
		},
	});

	return {
		createTask,
		createScheduleActivity,
		checkWeeklyAiSuggestionLimits,
		getUserTasks,
		getUserScheduledActivities,
	};
}