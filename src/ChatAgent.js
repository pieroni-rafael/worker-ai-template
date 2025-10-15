import { Agent } from 'agents';
import { streamText, convertToModelMessages, stepCountIs } from 'ai';
import openai from './helpers/openai.js';
import { buildTools } from './tools.js';
import { getSystemPrompt } from './prompts/system.js';
import { getAnamnesisSystemPrompt } from './prompts/anamnesisSystem.js';
import { formatAnamnesisForContext } from './functions/anamnesisFormatter.js';
import { getAcquaintancesContext } from './functions/acquaintancesContext.js';
import { checkAndGetAnamnesis } from './functions/anamnesisSQL.js';
import { getDoc, updateDoc, setDoc } from './firestore.js';
import { initializeMessagesTables, saveMessageToSQL, getMessagesFromSQL, getRecentMessagesFromSQL } from './functions/messagesSQL.js';

// Simple chat agent that stores messages in Durable Object state.
export class ChatAgent extends Agent {
	// Define initial state
	initialState = {
		messages: [],
		preferredLanguage: 'Brazilian Portuguese',
		firestoreAnamnesisChecked: false,
		sqlTablesInitialized: false,
		notifications: [],
	};

	// Handle HTTP requests to this Agent instance.
	// GET  -> returns JSON with the current conversation history
	// POST -> expects JSON { messages: UIMessage[] } and streams back
	async onRequest(request) {
		const { method } = request;
		const url = new URL(request.url);
		const path = url.pathname;

		// CORS preflight support - handle silently without logging
		if (method === 'OPTIONS') {
			return new Response(null, {
				status: 204,
				headers: {
					'Access-Control-Allow-Origin': '*',
					'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
					'Access-Control-Allow-Headers': 'Content-Type',
					'Access-Control-Max-Age': '86400',
				},
			});
		}

		if (method === 'GET') {
			// Route to different handlers based on path
			if (path.includes('/schedule-all')) {
				// Combined endpoint for all schedule data
				const [{ getScheduleItems }, { getScheduledTherapySessions }, { getActivityCompletions }] = await Promise.all([
					import('./functions/scheduleSQL.js'),
					import('./functions/scheduleSQL.js'),
					import('./functions/scheduleSQL.js'),
				]);

				const date = url.searchParams.get('date');

				// Fetch all data in parallel
				const [items, sessions, completions] = await Promise.all([
					getScheduleItems(this),
					getScheduledTherapySessions(this),
					getActivityCompletions(this, date),
				]);

				return new Response(JSON.stringify({ items, sessions, completions }), {
					headers: {
						'Content-Type': 'application/json',
						'Access-Control-Allow-Origin': '*',
						'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
						'Access-Control-Allow-Headers': 'Content-Type',
					},
				});
			} else if (path.includes('/tasks')) {
				// Import tasks functions
				const { getTasks, getTaskStats } = await import('./functions/tasksSQL.js');
				const tasks = await getTasks(this);
				const stats = await getTaskStats(this);

				return new Response(JSON.stringify({ tasks, stats }), {
					headers: {
						'Content-Type': 'application/json',
						'Access-Control-Allow-Origin': '*',
						'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
						'Access-Control-Allow-Headers': 'Content-Type',
					},
				});
			} else if (path.includes('/schedule')) {
				// Import schedule functions
				const { getScheduleItems } = await import('./functions/scheduleSQL.js');
				const items = await getScheduleItems(this);

				return new Response(JSON.stringify({ items }), {
					headers: {
						'Content-Type': 'application/json',
						'Access-Control-Allow-Origin': '*',
						'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
						'Access-Control-Allow-Headers': 'Content-Type',
					},
				});
			} else if (path.includes('/therapy-sessions')) {
				// Import therapy session functions
				const { getScheduledTherapySessions } = await import('./functions/scheduleSQL.js');
				const sessions = await getScheduledTherapySessions(this);

				return new Response(JSON.stringify({ sessions }), {
					headers: {
						'Content-Type': 'application/json',
						'Access-Control-Allow-Origin': '*',
						'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
						'Access-Control-Allow-Headers': 'Content-Type',
					},
				});
			} else if (path.includes('/activity-completions')) {
				// Import activity completion functions
				const { getActivityCompletions, getActivityCompletionsRange } = await import('./functions/scheduleSQL.js');
				const date = url.searchParams.get('date');
				const startDate = url.searchParams.get('startDate');
				const endDate = url.searchParams.get('endDate');

				let completions;
				if (startDate && endDate) {
					// Get completions for a date range
					completions = await getActivityCompletionsRange(this, startDate, endDate);
				} else {
					// Get completions for a single date
					completions = await getActivityCompletions(this, date);
				}

				return new Response(JSON.stringify({ completions }), {
					headers: {
						'Content-Type': 'application/json',
						'Access-Control-Allow-Origin': '*',
						'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
						'Access-Control-Allow-Headers': 'Content-Type',
					},
				});
			} else {
				// Default: return chat messages
				await initializeMessagesTables(this);
				const messages = await getMessagesFromSQL(this, 200);

				return new Response(JSON.stringify({ messages }), {
					headers: {
						'Content-Type': 'application/json',
						'Access-Control-Allow-Origin': '*',
						'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
						'Access-Control-Allow-Headers': 'Content-Type',
					},
				});
			}
		}

		if (method === 'POST') {
			try {
				const data = await request.json();

				// Route to different handlers based on path
				if (path.includes('/tasks')) {
					const { addTask, updateTaskCompletion } = await import('./functions/tasksSQL.js');

					if (data.action === 'complete') {
						const result = await updateTaskCompletion(this, data.taskId, data.completed);
						return new Response(JSON.stringify(result), {
							headers: {
								'Content-Type': 'application/json',
								'Access-Control-Allow-Origin': '*',
								'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
								'Access-Control-Allow-Headers': 'Content-Type',
							},
						});
					} else {
						const result = await addTask(this, data);
						return new Response(JSON.stringify(result), {
							headers: {
								'Content-Type': 'application/json',
								'Access-Control-Allow-Origin': '*',
								'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
								'Access-Control-Allow-Headers': 'Content-Type',
							},
						});
					}
				} else if (path.includes('/activity-completions')) {
					const { saveActivityCompletion } = await import('./functions/scheduleSQL.js');
					const result = await saveActivityCompletion(this, data);
					return new Response(JSON.stringify(result), {
						headers: {
							'Content-Type': 'application/json',
							'Access-Control-Allow-Origin': '*',
							'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
							'Access-Control-Allow-Headers': 'Content-Type',
						},
					});
				}

				// Default: handle chat messages
				console.log('📦 Received data:', JSON.stringify(data, null, 2));

				// Handle both formats: { messages: [...] } and direct array
				const uiMessages = data?.messages || (Array.isArray(data) ? data : null);

				if (!uiMessages || !Array.isArray(uiMessages)) {
					return new Response(JSON.stringify({ error: "Invalid 'messages' provided. Expected { messages: [...] } or array" }), {
						status: 400,
						headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
					});
				}

				const preferredLanguage = data?.preferredLanguage || 'Brazilian Portuguese';
				const timezone = data?.timezone || 'America/Sao_Paulo';
				const timezoneOffset = data?.timezoneOffset || 'UTC-3';

				if (this.state.preferredLanguage !== preferredLanguage) {
					this.setState({ preferredLanguage });
				}

				// Store timezone in state for tools to use
				if (this.state.timezone !== timezone) {
					this.setState({ timezone, timezoneOffset });
				}

				// Save user message to SQL
				const lastUserMessage = uiMessages[uiMessages.length - 1];
				if (lastUserMessage && lastUserMessage.role === 'user') {
					await saveMessageToSQL(this, {
						role: 'user',
						parts: lastUserMessage.parts || [{ type: 'text', text: lastUserMessage.content }],
						timestamp: Date.now(),
					});
				}

				// Convert UI messages to model messages
				const messages = convertToModelMessages(uiMessages);

				// Check anamnesis status
				console.log('🔍 Checking anamnesis status...');
				const anamnesisCheck = await checkAndGetAnamnesis(this, this.env);
				console.log('📋 Anamnesis check result:', { exists: anamnesisCheck.exists, completed: anamnesisCheck.completed });

				// If anamnesis exists in SQL but we haven't checked Firestore consistency yet
				if (anamnesisCheck.exists && anamnesisCheck.completed && !this.state.firestoreAnamnesisChecked) {
					try {
						// Get the Firestore document to check if it's marked as completed
						const userId = this.name;
						const firestoreDoc = await getDoc('anamnesis', userId, this.env);

						if (firestoreDoc && !firestoreDoc.completed) {
							console.log('🔧 Fixing Firestore anamnesis - marking as completed');
							// Update Firestore to mark as completed
							await updateDoc(
								'anamnesis',
								userId,
								{
									...firestoreDoc,
									completed: true,
									completedAt: Date.now(),
								},
								this.env
							);
						}

						// Mark as checked in state
						this.setState({ firestoreAnamnesisChecked: true });
					} catch (error) {
						console.error('Error checking/updating Firestore anamnesis:', error);
						// Even if error, mark as checked to avoid repeated attempts
						this.setState({ firestoreAnamnesisChecked: true });
					}
				}

				// Get acquaintances context for better relationship tracking
				let acquaintancesContext = '';
				try {
					acquaintancesContext = await getAcquaintancesContext(this);
				} catch (error) {
					// Silently ignore if table doesn't exist yet
					if (!error.message?.includes('no such table')) {
						console.error('Error getting acquaintances context:', error);
					}
				}

				// Get anamnesis context (both for incomplete and completed)
				let anamnesisContext = '';
				if (anamnesisCheck.data) {
					anamnesisContext = formatAnamnesisForContext(anamnesisCheck.data);
				}

				console.info('Anamnesis completed:', anamnesisCheck.completed);
				console.log('💬 Starting AI streaming...');

				// Choose system prompt based on anamnesis completion
				const systemPrompt = anamnesisCheck.completed
					? getSystemPrompt({ preferredLanguage, acquaintancesContext, anamnesisContext })
					: getAnamnesisSystemPrompt({ preferredLanguage, acquaintancesContext, anamnesisContext });

				const result = streamText({
					model: openai('gpt-4o-mini'),
					system: systemPrompt,
					messages,
					tools: buildTools(this),
					stopWhen: stepCountIs(5), // Allow multiple tool calls and a response
					onStepFinish: ({ text, toolCalls, toolResults, finishReason }) => {
						console.log('🔧 Stream step finished:', {
							text: text?.substring(0, 100) + (text?.length > 100 ? '...' : ''),
							toolCallsCount: toolCalls?.length || 0,
							toolResultsCount: toolResults?.length || 0,
							finishReason,
							toolNames: toolCalls?.map((tc) => tc.toolName) || [],
						});
					},
					onFinish: async ({ text }) => {
						// Save assistant's response to SQL
						if (text) {
							await saveMessageToSQL(this, {
								role: 'assistant',
								parts: [{ type: 'text', text }],
								timestamp: Date.now(),
							});
							console.log('💾 Assistant message saved to SQL');
						}
					},
				});

				const response = result.toUIMessageStreamResponse();
				// Add CORS headers to the streaming response
				response.headers.set('Access-Control-Allow-Origin', '*');
				response.headers.set('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
				response.headers.set('Access-Control-Allow-Headers', 'Content-Type');
				return response;
			} catch (err) {
				console.error('Request processing error:', err);
				console.error('Error stack:', err.stack);
				return new Response(
					JSON.stringify({
						error: err.message || 'Processing error',
						stack: err.stack,
						details: err.toString(),
					}),
					{
						status: 400,
						headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
					}
				);
			}
		}

		return new Response('Method not allowed', { status: 405, headers: { 'Access-Control-Allow-Origin': '*' } });
	}

	// Override the default error handler to provide better error responses
	async onError(error) {
		console.error('ChatAgent error:', error);

		// Check for Durable Object reset error
		if (error.message?.includes('Durable Object reset')) {
			return new Response(
				JSON.stringify({
					error: 'Durable Object reset because its code was updated.',
					retry: true,
					userMessage: 'Sistema atualizado. Por favor, tente novamente.',
				}),
				{
					status: 503,
					headers: {
						'Content-Type': 'application/json',
						'Access-Control-Allow-Origin': '*',
						'Retry-After': '1',
					},
				}
			);
		}

		// Generic error response
		return new Response(
			JSON.stringify({
				error: 'Internal server error',
				userMessage: 'Erro no servidor. Tente novamente.',
			}),
			{
				status: 500,
				headers: {
					'Content-Type': 'application/json',
					'Access-Control-Allow-Origin': '*',
				},
			}
		);
	}

	// Handle alarm triggers from Durable Object
	async alarm() {
		console.log('⏰ Alarm triggered!');
		// The parent class will handle calling the appropriate callback
		return super.alarm();
	}

	// Callback method for scheduled reminders
	async reminderCallback(data) {
		try {
			console.log('⏰ Reminder triggered at:', new Date().toISOString());
			console.log('📦 Reminder data:', data);

			// Use userId from data (passed when scheduling)
			const userId = data.userId;

			if (!userId) {
				console.error('❌ No userId available for reminder callback');
				return { success: false, error: 'No userId available' };
			}

			// Use preferred language from data (passed when scheduling)
			const preferredLanguage = data.preferredLanguage || 'Portuguese';

			// Generate a natural reminder message using AI
			const { generateText } = await import('ai');
			const openai = (await import('./helpers/openai.js')).default;

			const reminderPrompt = `You are delivering a scheduled reminder to the user. Create a natural, friendly reminder message.

User's language: ${preferredLanguage}
Reminder content: ${data.message}
Original request: "${data.originalRequest}"

Create a warm, supportive reminder message in ${preferredLanguage}. Include:
1. A friendly greeting with a bell emoji 🔔
2. The reminder message
3. A brief acknowledgment that this was requested by them

Keep it conversational and caring. Output ONLY the reminder message, nothing else.`;

			const { text: reminderText } = await generateText({
				model: openai('gpt-4o-mini'),
				prompt: reminderPrompt,
				temperature: 0.7,
			});

			const timestamp = Date.now();

			// Create the reminder message
			const reminderMessage = {
				id: `reminder_${timestamp}_${Math.random().toString(36).substring(2, 9)}`,
				role: 'assistant',
				parts: [{ type: 'text', text: reminderText }],
				timestamp: timestamp,
			};

			// Save to SQL
			console.log('💾 Saving reminder message to SQL:', reminderMessage);
			const { saveMessageToSQL } = await import('./functions/messagesSQL.js');
			const saveResult = await saveMessageToSQL(this, reminderMessage);
			console.log('✅ Save result:', saveResult);

			// Also store in state for redundancy
			const notifications = Array.isArray(this.state.notifications) ? this.state.notifications : [];
			notifications.push({
				type: 'reminder',
				message: data.message,
				originalRequest: data.originalRequest,
				timestamp,
				messageId: reminderMessage.id,
				delivered: true,
			});

			// Keep only last 50 notifications
			if (notifications.length > 50) {
				notifications.splice(0, notifications.length - 50);
			}

			this.setState({ notifications });

			console.log('✅ Reminder delivered to SQL:', {
				messageId: reminderMessage.id,
				userId,
				reminder: data.message,
			});

			return { success: true, message: 'Reminder delivered', messageId: reminderMessage.id };
		} catch (error) {
			console.error('❌ Error in reminder callback:', {
				error: error.message,
				stack: error.stack,
				data,
			});

			// Try to at least save the notification in state
			try {
				const notifications = Array.isArray(this.state.notifications) ? this.state.notifications : [];
				notifications.push({
					type: 'reminder',
					message: data.message,
					originalRequest: data.originalRequest,
					timestamp: Date.now(),
					delivered: false,
					error: error.message,
				});
				this.setState({ notifications });
			} catch (stateError) {
				console.error('Failed to save notification to state:', stateError);
			}

			return { success: false, error: error.message };
		}
	}

	// Callback method for session end notification
	async endSessionCallback(data) {
		try {
			console.log('⏰ Session end callback triggered:', data);

			const timestamp = Date.now();
			const userId = data.userId || this.name;

			// Create session end message
			const sessionEndMessage = {
				content: [
					{
						type: 'text',
						text: `⏰ **Fim da Sessão Terapêutica**\n\nO tempo da nossa sessão chegou ao fim. Como você se sente? Gostaria de agendar a próxima sessão?`,
					},
				],
				sender: 'ai',
				timestamp: new Date(timestamp),
				conversationId: 'default',
				type: 'session_end',
				sessionId: data.sessionId,
			};

			const messageId = `session_end_${timestamp}_${Math.random().toString(36).substring(2, 9)}`;
			await setDoc(`conversations/${userId}/messages`, messageId, sessionEndMessage, this.env);

			// Update state to indicate session should end
			this.setState({
				sessionEndTriggered: true,
				sessionId: data.sessionId,
			});

			console.log('✅ Session end notification delivered');
			return { success: true, message: 'Session end notification delivered' };
		} catch (error) {
			console.error('❌ Error in session end callback:', error);
			return { success: false, error: error.message };
		}
	}

	// Callback method for session reminder (30 minutes before)
	async sessionReminderCallback(data) {
		try {
			console.log('⏰ Session reminder callback triggered:', data);

			const timestamp = Date.now();
			const userId = data.userId || this.name;

			const reminderMessage = {
				content: [
					{
						type: 'text',
						text: `📅 **Lembrete de Sessão Terapêutica**\n\nSua sessão está agendada para daqui a 30 minutos (${new Date(
							data.duration
						)} minutos.\n\nPrepare-se encontrando um local tranquilo e reserve esse tempo para você. 💙`,
					},
				],
				sender: 'ai',
				timestamp: new Date(timestamp),
				conversationId: 'default',
				type: 'session_reminder',
				sessionId: data.sessionId,
			};

			const messageId = `session_reminder_${timestamp}_${Math.random().toString(36).substring(2, 9)}`;
			await setDoc(`conversations/${userId}/messages`, messageId, reminderMessage, this.env);

			console.log('✅ Session reminder delivered');
			return { success: true, message: 'Session reminder delivered' };
		} catch (error) {
			console.error('❌ Error in session reminder callback:', error);
			return { success: false, error: error.message };
		}
	}

	// Callback method for session start
	async sessionStartCallback(data) {
		try {
			console.log('⏰ Session start callback triggered:', data);

			const timestamp = Date.now();
			const userId = data.userId || this.name;

			const startMessage = {
				content: [
					{
						type: 'text',
						text: `🌟 **Hora da sua Sessão Terapêutica!**\n\nOlá! É hora de iniciarmos nossa sessão terapêutica de ${data.duration} minutos.\n\nEstou aqui para te ouvir e te acompanhar neste momento. Como você está se sentindo agora? Há algo específico que gostaria de trabalhar hoje?\n\n💙 *Lembre-se: este é o seu espaço seguro.*`,
					},
				],
				sender: 'ai',
				timestamp: new Date(timestamp),
				conversationId: 'default',
				type: 'session_start',
				sessionId: data.sessionId,
			};

			const messageId = `session_start_${timestamp}_${Math.random().toString(36).substring(2, 9)}`;
			await setDoc(`conversations/${userId}/messages`, messageId, startMessage, this.env);

			// Mark that a session should start
			this.setState({
				sessionStartTriggered: true,
				pendingSessionId: data.sessionId,
				pendingSessionDuration: data.duration,
			});

			console.log('✅ Session start notification delivered');
			return { success: true, message: 'Session start notification delivered' };
		} catch (error) {
			console.error('❌ Error in session start callback:', error);
			return { success: false, error: error.message };
		}
	}
}
