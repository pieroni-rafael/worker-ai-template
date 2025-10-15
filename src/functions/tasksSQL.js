import { ensureTablesExist } from './initSQL.js';

// Get all tasks
export async function getTasks(agent) {
	await ensureTablesExist(agent);
	
	try {
		const result = await agent.sql`
			SELECT * FROM tasks 
			ORDER BY created_at DESC
		`;
		return result;
	} catch (error) {
		console.error('Error getting tasks:', error);
		return [];
	}
}

// Get active tasks
export async function getActiveTasks(agent) {
	await ensureTablesExist(agent);
	
	try {
		const result = await agent.sql`
			SELECT * FROM tasks 
			WHERE completed = 0
			ORDER BY priority DESC, created_at DESC
		`;
		return result;
	} catch (error) {
		console.error('Error getting active tasks:', error);
		return [];
	}
}

// Get completed tasks
export async function getCompletedTasks(agent) {
	await ensureTablesExist(agent);
	
	try {
		const result = await agent.sql`
			SELECT * FROM tasks 
			WHERE completed = 1
			ORDER BY completed_at DESC
			LIMIT 50
		`;
		return result;
	} catch (error) {
		console.error('Error getting completed tasks:', error);
		return [];
	}
}

// Add a new task
export async function addTask(agent, task) {
	await ensureTablesExist(agent);
	
	try {
		const id = task.id || `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
		
		await agent.sql`
			INSERT INTO tasks (
				id, title, description, suggested_by_ai, priority, due_date
			) VALUES (
				${id},
				${task.title},
				${task.description || null},
				${task.suggestedByAi ? 1 : 0},
				${task.priority || 0},
				${task.dueDate || null}
			)
		`;
		
		return { success: true, id };
	} catch (error) {
		console.error('Error adding task:', error);
		return { success: false, error: error.message };
	}
}

// Update task completion status
export async function updateTaskCompletion(agent, taskId, completed) {
	await ensureTablesExist(agent);
	
	try {
		const completedAt = completed ? Date.now() : null;
		
		await agent.sql`
			UPDATE tasks 
			SET completed = ${completed ? 1 : 0}, 
			    completed_at = ${completedAt}
			WHERE id = ${taskId}
		`;
		
		return { success: true };
	} catch (error) {
		console.error('Error updating task:', error);
		return { success: false, error: error.message };
	}
}

// Delete a task
export async function deleteTask(agent, taskId) {
	await ensureTablesExist(agent);
	
	try {
		await agent.sql`
			DELETE FROM tasks WHERE id = ${taskId}
		`;
		
		return { success: true };
	} catch (error) {
		console.error('Error deleting task:', error);
		return { success: false, error: error.message };
	}
}

// Get task statistics
export async function getTaskStats(agent) {
	await ensureTablesExist(agent);
	
	try {
		// Get today's completed tasks
		const todayStart = new Date();
		todayStart.setHours(0, 0, 0, 0);
		const todayTimestamp = todayStart.getTime();
		
		const todayCompleted = await agent.sql`
			SELECT COUNT(*) as count 
			FROM tasks 
			WHERE completed = 1 
			AND completed_at >= ${todayTimestamp}
		`;
		
		const totalActive = await agent.sql`
			SELECT COUNT(*) as count 
			FROM tasks 
			WHERE completed = 0
		`;
		
		const totalCompleted = await agent.sql`
			SELECT COUNT(*) as count 
			FROM tasks 
			WHERE completed = 1
		`;
		
		return {
			todayCompleted: todayCompleted[0]?.count || 0,
			totalActive: totalActive[0]?.count || 0,
			totalCompleted: totalCompleted[0]?.count || 0
		};
	} catch (error) {
		console.error('Error getting task stats:', error);
		return {
			todayCompleted: 0,
			totalActive: 0,
			totalCompleted: 0
		};
	}
}