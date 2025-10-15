import { tool } from 'ai';
import { z } from 'zod';

export function buildReminderTools(agent) {
	const scheduleReminder = tool({
		description: 'Schedule a reminder for the user at a specific time in the future',
		inputSchema: z.object({
			message: z.string().describe('The reminder message to show to the user'),
			delayInSeconds: z.number().describe('How many seconds from now to show the reminder'),
			originalRequest: z.string().describe('What the user originally asked for'),
		}),
		execute: async ({ message, delayInSeconds, originalRequest }) => {
			try {
				// Validate delay is reasonable (max 24 hours)
				if (delayInSeconds < 1) {
					return {
						success: false,
						message: 'O lembrete precisa ser agendado para pelo menos 1 segundo no futuro.',
					};
				}

				if (delayInSeconds > 86400) {
					// 24 hours
					return {
						success: false,
						message: 'Posso agendar lembretes apenas para as próximas 24 horas.',
					};
				}

				// Get the userId from the agent name
				const userId = agent.name;
				
				// Get preferred language from agent state
				const preferredLanguage = agent.state?.preferredLanguage || 'Portuguese';
				
				// Schedule the reminder using the Agent's schedule method
				const { taskId } = await agent.schedule(delayInSeconds, 'reminderCallback', {
					message,
					originalRequest,
					userId,
					preferredLanguage,
					scheduledAt: Date.now(),
					scheduledFor: Date.now() + delayInSeconds * 1000,
				});

				// Format the time for user feedback
				const minutesFromNow = Math.round(delayInSeconds / 60);
				const hoursFromNow = Math.round(delayInSeconds / 3600);

				let timeDescription;
				if (delayInSeconds < 60) {
					timeDescription = `${delayInSeconds} segundo${delayInSeconds > 1 ? 's' : ''}`;
				} else if (minutesFromNow < 60) {
					timeDescription = `${minutesFromNow} minuto${minutesFromNow > 1 ? 's' : ''}`;
				} else {
					timeDescription = `${hoursFromNow} hora${hoursFromNow > 1 ? 's' : ''}`;
				}

				// Log for debugging
				console.log(`📅 Scheduling reminder for ${timeDescription} from now`, {
					message,
					delayInSeconds,
					scheduledFor: new Date(Date.now() + delayInSeconds * 1000).toISOString(),
				});

				return {
					success: true,
					message: `✅ Lembrete agendado! Vou te lembrar em ${timeDescription}.`,
					taskId,
					scheduledFor: new Date(Date.now() + delayInSeconds * 1000).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
					timeDescription,
				};
			} catch (error) {
				console.error('Failed to schedule reminder:', error);
				return {
					success: false,
					error: error.message,
					message: 'Erro ao agendar o lembrete. Tente novamente.',
				};
			}
		},
	});

	const getScheduledReminders = tool({
		description: 'Get all currently scheduled reminders',
		inputSchema: z.object({}),
		execute: async () => {
			try {
				// Get all scheduled tasks
				const tasks = await agent.getSchedules();

				// Filter for reminder tasks (with safety check)
				const reminders = (tasks || []).filter((task) => task.method === 'reminderCallback');

				if (reminders.length === 0) {
					return {
						success: true,
						message: 'Você não tem lembretes agendados no momento.',
						reminders: [],
					};
				}

				// Format reminders for display
				const formattedReminders = reminders.map((reminder) => ({
					id: reminder.id,
					message: reminder.data?.message || 'Lembrete',
					scheduledFor: new Date(reminder.data?.scheduledFor || reminder.runAt).toLocaleString('pt-BR'),
					originalRequest: reminder.data?.originalRequest,
				}));

				return {
					success: true,
					message: `Você tem ${reminders.length} lembrete${reminders.length > 1 ? 's' : ''} agendado${reminders.length > 1 ? 's' : ''}.`,
					reminders: formattedReminders,
				};
			} catch (error) {
				console.error('Failed to get reminders:', error);
				return {
					success: false,
					error: error.message,
					message: 'Erro ao buscar lembretes.',
				};
			}
		},
	});

	const cancelReminder = tool({
		description: 'Cancel a scheduled reminder',
		inputSchema: z.object({
			taskId: z.string().describe('The ID of the reminder to cancel'),
		}),
		execute: async ({ taskId }) => {
			try {
				const cancelled = await agent.cancelSchedule(taskId);

				if (cancelled) {
					return {
						success: true,
						message: '❌ Lembrete cancelado com sucesso.',
					};
				} else {
					return {
						success: false,
						message: 'Lembrete não encontrado. Pode já ter sido executado ou cancelado.',
					};
				}
			} catch (error) {
				console.error('Failed to cancel reminder:', error);
				return {
					success: false,
					error: error.message,
					message: 'Erro ao cancelar o lembrete.',
				};
			}
		},
	});

	const checkPendingNotifications = tool({
		description: 'Check if there are any pending notifications or reminders that were triggered while the user was away',
		inputSchema: z.object({}),
		execute: async () => {
			try {
				const notifications = Array.isArray(agent.state.notifications) ? agent.state.notifications : [];
				const unreadNotifications = notifications.filter((n) => !n.read);

				if (unreadNotifications.length === 0) {
					return {
						success: true,
						hasNotifications: false,
						message: 'Nenhuma notificação pendente.',
					};
				}

				// Mark notifications as read
				const updatedNotifications = notifications.map((n) => ({
					...n,
					read: true,
				}));
				agent.setState({ notifications: updatedNotifications });

				// Format notifications for display
				const formattedNotifications = unreadNotifications.map((n) => ({
					type: n.type,
					message: n.message,
					time: new Date(n.timestamp).toLocaleString('pt-BR'),
					originalRequest: n.originalRequest,
				}));

				return {
					success: true,
					hasNotifications: true,
					count: unreadNotifications.length,
					notifications: formattedNotifications,
					message: `Você tem ${unreadNotifications.length} lembrete${unreadNotifications.length > 1 ? 's' : ''} que aconteceu${
						unreadNotifications.length > 1 ? 'ram' : ''
					} enquanto estava fora.`,
				};
			} catch (error) {
				console.error('Failed to check notifications:', error);
				return {
					success: false,
					error: error.message,
				};
			}
		},
	});

	return {
		scheduleReminder,
		getScheduledReminders,
		cancelReminder,
		checkPendingNotifications,
	};
}
