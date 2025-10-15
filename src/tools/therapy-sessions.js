import { tool } from 'ai';
import { z } from 'zod';
import { 
	scheduleTherapySession as saveTherapySession,
	updateTherapySessionStatus,
	checkWeeklySessionStatus as checkSessions,
	saveTherapySessionSummary
} from '../functions/scheduleSQL.js';
import { generateId } from '../utils.js';

export function buildTherapySessionTools(agent) {
	const userId = agent.name;

	// Internal helper function to parse relative dates using AI
	const parseRelativeDateInternal = async (userRequest) => {
		try {
			const { generateObject } = await import('ai');
			const openai = (await import('../helpers/openai.js')).default;
			
			// Get user's timezone from agent state
			const userTimezone = agent.state?.timezone || 'America/Sao_Paulo';
			const timezoneOffset = agent.state?.timezoneOffset || 'UTC-3';
			const currentDate = new Date();
			
			console.log('🗓️ Parsing date internally:', {
				userRequest,
				currentDate: currentDate.toISOString(),
				timezone: userTimezone,
				timezoneOffset
			});
			
			const result = await generateObject({
				model: openai('gpt-4o-mini'),
				schema: z.object({
					isoDate: z.string().describe('Date in ISO 8601 format (e.g., 2024-12-25T10:00:00.000Z)'),
					reasoning: z.string().describe('Brief explanation of how the date was calculated')
				}),
				prompt: `You are a date parser for scheduling therapy sessions.

CRITICAL INFORMATION:
- TODAY'S DATE AND TIME: ${currentDate.toISOString()}
- Day of week: ${currentDate.toLocaleDateString('en-US', { weekday: 'long' })}
- Full date: ${currentDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
- User's timezone: ${userTimezone} (${timezoneOffset})
- User's request: "${userRequest}"

PARSING RULES:
1. ALWAYS use the provided current date (${currentDate.toISOString()}) as the reference point
2. Common patterns:
   - "amanhã" / "tomorrow" = add 1 day to current date
   - "hoje" / "today" = use current date
   - "próxima [dia]" / "next [day]" = find next occurrence of that weekday
   - "segunda-feira" / "monday" = next monday (or today if today is monday and time hasn't passed)
   - Specific dates like "dia 18" = use current month/year unless specified
3. If no time specified, default to 10:00 AM in user's timezone
4. Handle Portuguese, English, and Spanish inputs
5. Return the calculated date in ISO 8601 format

EXAMPLES based on today (${currentDate.toISOString()}):
- "amanhã às 15h" = ${new Date(currentDate.getTime() + 24*60*60*1000).toISOString().split('T')[0]}T15:00:00.000Z
- "segunda-feira às 18h" = (calculate next monday)T18:00:00.000Z
- "hoje às 17h" = ${currentDate.toISOString().split('T')[0]}T17:00:00.000Z

Return the ISO date and explain your calculation briefly.`,
				temperature: 0,
			});
			
			console.log('🤖 AI date parsing result:', {
				isoDate: result.object.isoDate,
				reasoning: result.object.reasoning
			});
			
			// Parse the ISO date
			const parsedDate = new Date(result.object.isoDate);
			
			// Validate the parsed date
			if (isNaN(parsedDate.getTime())) {
				throw new Error(`Invalid date generated: ${result.object.isoDate}`);
			}
			
			// Format as ISO string which JavaScript Date constructor can parse reliably
			const formattedDate = parsedDate.toISOString();
			console.log('📅 Final formatted date:', formattedDate);
			
			return {
				success: true,
				parsedDate: formattedDate,
				timestamp: parsedDate.getTime(),
			};
		} catch (error) {
			console.error('Error parsing relative date:', error);
			return {
				success: false,
				error: error.message,
			};
		}
	};

	const startTherapySession = tool({
		description: 'Start a formal therapy session (30-60 minutes). Use only when starting a structured therapeutic session.',
		inputSchema: z.object({
			duration: z.number().min(30).max(60).default(50).describe('Session duration in minutes'),
			sessionType: z.enum(['regular', 'initial', 'review']).default('regular').describe('Type of therapy session'),
		}),
		execute: async ({ duration = 50, sessionType = 'regular' }) => {
			try {
				const sessionId = generateId();
				const startTime = Date.now();
				const endTime = startTime + duration * 60 * 1000;

				// Note: Session data could be saved to SQL if needed
				// For now, we track it in agent state only

				// Update agent state to track current session
				agent.setState({
					currentSession: {
						id: sessionId,
						startTime,
						endTime,
						duration,
						messageCount: 0,
					},
				});

				// Schedule session end reminder
				const durationInSeconds = duration * 60;
				await agent.schedule(durationInSeconds, 'endSessionCallback', {
					sessionId,
					userId,
					scheduledEndTime: endTime,
				});

				return {
					success: true,
					sessionId,
					duration,
					endTime,
				};
			} catch (error) {
				console.error('Failed to start therapy session:', error);
				return {
					success: false,
					error: error.message,
				};
			}
		},
	});

	const endTherapySession = tool({
		description: 'End the current therapy session and generate a detailed summary',
		inputSchema: z.object({
			sessionNotes: z.string().describe('Key observations and notes from the session'),
			nextSteps: z.string().optional().describe('Recommended next steps or homework'),
			emotionalState: z.string().describe('User emotional state at end of session'),
		}),
		execute: async ({ sessionNotes, nextSteps, emotionalState }) => {
			try {
				const currentSession = agent.state.currentSession;
				if (!currentSession) {
					return {
						success: false,
						error: 'No active session to end',
					};
				}

				const endTime = Date.now();
				const actualDuration = Math.round((endTime - currentSession.startTime) / 60000);

				// Generate detailed summary
				const summary = {
					sessionId: currentSession.id,
					userId,
					startTime: currentSession.startTime,
					endTime,
					plannedDuration: currentSession.duration,
					actualDuration,
					sessionNotes,
					nextSteps: nextSteps || 'Continuar processo terapêutico',
					emotionalState,
					messageCount: currentSession.messageCount || 0,
					completedAt: endTime,
					weekNumber: Math.floor((endTime - currentSession.startTime) / (7 * 24 * 60 * 60 * 1000)) + 1,
				};

				// Save summary to SQL
				await saveTherapySessionSummary(agent, summary);

				// Update session status in SQL if it was scheduled
				if (currentSession.originalScheduledId) {
					await updateTherapySessionStatus(agent, currentSession.originalScheduledId, 'completed');
				}

				// Clear current session from agent state
				agent.setState({ currentSession: null });

				return {
					success: true,
					sessionId: currentSession.id,
					actualDuration,
					summary,
				};
			} catch (error) {
				console.error('Failed to end therapy session:', error);
				return {
					success: false,
					error: error.message,
				};
			}
		},
	});

	const scheduleTherapySession = tool({
		description: 'Schedule a therapy session. Pass the date/time request EXACTLY as the user said it in their language. The tool handles all date parsing internally.',
		inputSchema: z.object({
			dateTimeRequest: z.string().describe('Pass the EXACT date/time as user said it: "amanhã às 15h", "tomorrow 3pm", "segunda-feira às 18h", etc. DO NOT parse or modify it.'),
			duration: z.number().min(30).max(60).default(50).describe('Session duration in minutes'),
			notes: z.string().optional().describe('Optional notes about the scheduled session'),
		}),
		execute: async ({ dateTimeRequest, duration = 50, notes }) => {
			try {
				console.log('📅 scheduleTherapySession called with:', {
					dateTimeRequest,
					duration,
					notes,
					currentTime: new Date().toISOString()
				});
				
				// Parse the date internally
				const dateParseResult = await parseRelativeDateInternal(dateTimeRequest);
				
				if (!dateParseResult.success) {
					return {
						success: false,
						error: `Failed to parse date: ${dateParseResult.error}`,
					};
				}
				
				const scheduledTime = dateParseResult.timestamp;
				
				if (scheduledTime <= Date.now()) {
					console.error('❌ Date is in the past:', dateParseResult.parsedDate, 'vs now:', new Date().toISOString());
					return {
						success: false,
						error: 'Cannot schedule session in the past. Please choose a future date.',
					};
				}

				const sessionId = generateId();
				
				// Save to SQL
				const result = await saveTherapySession(agent, {
					id: sessionId,
					scheduledFor: scheduledTime,
					duration,
					notes: notes || '',
					status: 'scheduled'
				});

				if (!result.success) {
					throw new Error(result.error);
				}

				// Schedule reminder 30 minutes before
				const reminderTime = scheduledTime - 30 * 60 * 1000;
				const delayInSeconds = Math.max(1, Math.round((reminderTime - Date.now()) / 1000));

				if (delayInSeconds > 1) {
					await agent.schedule(delayInSeconds, 'sessionReminderCallback', {
						sessionId,
						userId,
						scheduledTime,
						duration,
					});
				}

				// Schedule session start message
				const startDelayInSeconds = Math.max(1, Math.round((scheduledTime - Date.now()) / 1000));
				await agent.schedule(startDelayInSeconds, 'sessionStartCallback', {
					sessionId,
					userId,
					duration,
				});

				return {
					success: true,
					sessionId,
					scheduledFor: scheduledTime,
					duration,
				};
			} catch (error) {
				console.error('Failed to schedule therapy session:', error);
				return {
					success: false,
					error: error.message,
				};
			}
		},
	});

	const checkWeeklySessionStatus = tool({
		description: 'Check if user has any scheduled or completed therapy sessions. Use this when user asks about their scheduled sessions or therapy schedule.',
		inputSchema: z.object({}),
		execute: async () => {
			try {
				// Get session status from SQL
				const sessionStatus = await checkSessions(agent);
				
				const hasCompletedThisWeek = sessionStatus.hasCompletedThisWeek;
				const hasScheduledThisWeek = sessionStatus.hasScheduledThisWeek;
				const needsToSchedule = !hasCompletedThisWeek && !hasScheduledThisWeek;
				
				// Get user's timezone and language for proper display
				const userTimezone = agent.state?.timezone || 'America/Sao_Paulo';
				const preferredLanguage = agent.state?.preferredLanguage || 'Brazilian Portuguese';
				
				// Map language to locale
				const localeMap = {
					'Brazilian Portuguese': 'pt-BR',
					'American English': 'en-US',
					'European Spanish': 'es-ES'
				};
				const locale = localeMap[preferredLanguage] || 'en-US';

				return {
					success: true,
					hasCompletedThisWeek,
					hasScheduledThisWeek,
					needsToSchedule,
					completedCount: sessionStatus.completedSessions.length,
					scheduledCount: sessionStatus.scheduledSessions.length,
					weekStart: new Date().setHours(0, 0, 0, 0),
					nextScheduled: hasScheduledThisWeek && sessionStatus.scheduledSessions[0] ? {
						timestamp: sessionStatus.scheduledSessions[0].scheduled_for,
						isoDate: new Date(sessionStatus.scheduledSessions[0].scheduled_for).toISOString(),
						localDate: new Date(sessionStatus.scheduledSessions[0].scheduled_for).toLocaleString(locale, { timeZone: userTimezone }),
						duration: sessionStatus.scheduledSessions[0].duration || 50,
						notes: sessionStatus.scheduledSessions[0].notes || ''
					} : null,
				};
			} catch (error) {
				console.error('Failed to check weekly session status:', error);
				return {
					success: false,
					error: error.message,
				};
			}
		},
	});

	return {
		startTherapySession,
		endTherapySession,
		scheduleTherapySession,
		checkWeeklySessionStatus,
	};
}
