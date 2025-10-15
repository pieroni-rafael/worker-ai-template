import { ensureTablesExist } from './initSQL.js';

// Schedule (recurring activities) functions
export async function getScheduleItems(agent) {
	await ensureTablesExist(agent);
	
	try {
		const result = await agent.sql`
			SELECT * FROM schedule 
			ORDER BY created_at ASC
		`;
		return result;
	} catch (error) {
		console.error('Error getting schedule items:', error);
		return [];
	}
}

export async function addScheduleItem(agent, item) {
	await ensureTablesExist(agent);
	
	try {
		const id = item.id || `schedule_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
		
		await agent.sql`
			INSERT INTO schedule (
				id, title, type, time, recurrence_kind, recurrence_days, recurrence_day, suggested_by_ai
			) VALUES (
				${id},
				${item.title},
				${item.type || null},
				${item.time || null},
				${item.recurrence?.kind || 'none'},
				${item.recurrence?.days ? JSON.stringify(item.recurrence.days) : null},
				${item.recurrence?.day || null},
				${item.suggestedByAi ? 1 : 0}
			)
		`;
		
		return { success: true, id };
	} catch (error) {
		console.error('Error adding schedule item:', error);
		return { success: false, error: error.message };
	}
}

// Therapy sessions functions
export async function getScheduledTherapySessions(agent) {
	await ensureTablesExist(agent);
	
	try {
		const result = await agent.sql`
			SELECT * FROM scheduled_therapy_sessions 
			WHERE status = 'scheduled'
			ORDER BY scheduled_for ASC
		`;
		return result;
	} catch (error) {
		console.error('Error getting scheduled therapy sessions:', error);
		return [];
	}
}

export async function scheduleTherapySession(agent, session) {
	await ensureTablesExist(agent);
	
	try {
		const id = session.id || `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
		
		await agent.sql`
			INSERT INTO scheduled_therapy_sessions (
				id, scheduled_for, duration, notes, status
			) VALUES (
				${id},
				${session.scheduledFor},
				${session.duration || 50},
				${session.notes || null},
				${session.status || 'scheduled'}
			)
		`;
		
		return { success: true, id };
	} catch (error) {
		console.error('Error scheduling therapy session:', error);
		return { success: false, error: error.message };
	}
}

export async function updateTherapySessionStatus(agent, sessionId, status) {
	await ensureTablesExist(agent);
	
	try {
		await agent.sql`
			UPDATE scheduled_therapy_sessions 
			SET status = ${status}
			WHERE id = ${sessionId}
		`;
		
		return { success: true };
	} catch (error) {
		console.error('Error updating therapy session:', error);
		return { success: false, error: error.message };
	}
}

// Check weekly therapy session status
export async function checkWeeklySessionStatus(agent) {
	await ensureTablesExist(agent);
	
	try {
		// Calculate start of current week (Monday)
		const now = new Date();
		const dayOfWeek = now.getDay();
		const monday = new Date(now);
		monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
		monday.setHours(0, 0, 0, 0);
		const weekStart = monday.getTime();
		
		// Get completed sessions this week
		const completedSessions = await agent.sql`
			SELECT * FROM therapy_session_summaries 
			WHERE completed_at >= ${weekStart}
			ORDER BY completed_at DESC
			LIMIT 10
		`;
		
		// Get scheduled sessions this week or future
		const scheduledSessions = await agent.sql`
			SELECT * FROM scheduled_therapy_sessions 
			WHERE status = 'scheduled' 
			AND scheduled_for >= ${weekStart}
			ORDER BY scheduled_for ASC
			LIMIT 10
		`;
		
		return {
			completedSessions,
			scheduledSessions,
			hasCompletedThisWeek: completedSessions.length > 0,
			hasScheduledThisWeek: scheduledSessions.length > 0
		};
	} catch (error) {
		console.error('Error checking weekly session status:', error);
		return {
			completedSessions: [],
			scheduledSessions: [],
			hasCompletedThisWeek: false,
			hasScheduledThisWeek: false
		};
	}
}

// Save therapy session summary
export async function saveTherapySessionSummary(agent, summary) {
	await ensureTablesExist(agent);
	
	try {
		const id = summary.id || `summary_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
		
		await agent.sql`
			INSERT INTO therapy_session_summaries (
				id, session_id, start_time, end_time, planned_duration, 
				actual_duration, session_notes, next_steps, emotional_state, 
				message_count, completed_at, week_number
			) VALUES (
				${id},
				${summary.sessionId},
				${summary.startTime},
				${summary.endTime},
				${summary.plannedDuration || null},
				${summary.actualDuration || null},
				${summary.sessionNotes || null},
				${summary.nextSteps || null},
				${summary.emotionalState || null},
				${summary.messageCount || 0},
				${summary.completedAt || Date.now()},
				${summary.weekNumber || null}
			)
		`;
		
		return { success: true, id };
	} catch (error) {
		console.error('Error saving therapy session summary:', error);
		return { success: false, error: error.message };
	}
}

// Activity completions functions
export async function getActivityCompletions(agent, date = null) {
	await ensureTablesExist(agent);
	
	try {
		if (date) {
			const result = await agent.sql`
				SELECT * FROM activity_completions 
				WHERE date = ${date}
				ORDER BY created_at DESC
			`;
			return result;
		} else {
			const result = await agent.sql`
				SELECT * FROM activity_completions 
				ORDER BY date DESC, created_at DESC
				LIMIT 100
			`;
			return result;
		}
	} catch (error) {
		console.error('Error getting activity completions:', error);
		return [];
	}
}

// Get activity completions for a date range
export async function getActivityCompletionsRange(agent, startDate, endDate) {
	await ensureTablesExist(agent);
	
	try {
		const result = await agent.sql`
			SELECT * FROM activity_completions 
			WHERE date >= ${startDate} AND date <= ${endDate}
			ORDER BY date ASC, created_at DESC
		`;
		return result;
	} catch (error) {
		console.error('Error getting activity completions range:', error);
		return [];
	}
}

export async function saveActivityCompletion(agent, completion) {
	await ensureTablesExist(agent);
	
	try {
		const id = completion.id || `completion_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
		
		// Use REPLACE to handle duplicates (upsert)
		await agent.sql`
			INSERT OR REPLACE INTO activity_completions (
				id, activity_id, date, completed, completed_at, 
				activity_title, activity_type
			) VALUES (
				${id},
				${completion.activityId},
				${completion.date},
				${completion.completed ? 1 : 0},
				${completion.completed ? Date.now() : null},
				${completion.activityTitle || null},
				${completion.activityType || null}
			)
		`;
		
		return { success: true, id };
	} catch (error) {
		console.error('Error saving activity completion:', error);
		return { success: false, error: error.message };
	}
}