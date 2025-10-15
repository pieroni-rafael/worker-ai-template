import { Database } from 'firebase-firestore-lite';
import { initGcp, getAccessToken } from './gcpAuth.js';

let db = null;

// Custom Auth adapter for firebase-firestore-lite
class ServiceAccountAuth {
	constructor(env) {
		this.env = env;
		initGcp(env);
	}

	async authorizedRequest(url, options = {}) {
		const token = await getAccessToken();

		// Add authorization header
		const headers = {
			...options.headers,
			Authorization: `Bearer ${token}`,
		};

		return fetch(url, {
			...options,
			headers,
		});
	}
}

export function initFirestore(env) {
	if (!db) {
		// Create custom auth instance
		const auth = new ServiceAccountAuth(env);

		db = new Database({
			projectId: env.GOOGLE_PROJECT_ID,
			auth, // Pass our custom auth adapter
		});
	}
	return db;
}

export function getDb(env) {
	if (!db) {
		initFirestore(env);
	}
	return db;
}

// Helper functions to maintain compatibility with existing code
export async function getDoc(collection, docId, env) {
	const database = getDb(env);
	const ref = database.ref(`${collection}/${docId}`);

	try {
		const doc = await ref.get();
		if (!doc) {
			return null;
		}

		// Return in the same format as our REST implementation
		return {
			...doc,
			id: doc.__meta__.id,
		};
	} catch (error) {
		// Handle various "not found" error types
		if (
			error.code === 'not-found' ||
			error.message?.includes('not found') ||
			(error.message?.includes('Document') && error.message?.includes('not found')) ||
			error.status === 404
		) {
			return null;
		}
		throw error;
	}
}

export async function setDoc(collection, docId, data, env) {
	const database = getDb(env);
	const ref = database.ref(`${collection}/${docId}`);

	// Remove any id field from data to avoid confusion
	const { id, ...cleanData } = data;

	await ref.set(cleanData);
	return { id: docId };
}

export async function updateDoc(collection, docId, data, env) {
	const database = getDb(env);
	const ref = database.ref(`${collection}/${docId}`);

	// Remove any id field from data to avoid confusion
	const { id, ...cleanData } = data;

	await ref.update(cleanData);
	return { id: docId };
}

/**
 * Query a collection with optional filters
 *
 * @param {string} collection - Collection name
 * @param {object} env - Environment variables
 * @param {object} options - Query options
 * @param {Array<string>} options.select - Field paths to return (if empty, returns whole document)
 * @param {Array} options.where - Array of where clauses, e.g. [['age', '>=', 21], ['status', '==', 'active']]
 * @param {string|object} options.orderBy - Field to order by, or object with {field, direction}
 * @param {Document} options.startAt - Document instance to start the query from
 * @param {Document} options.endAt - Document instance at which to end the query
 * @param {number} options.offset - Number of results to skip
 * @param {number} options.limit - Maximum number of results
 * @param {number} options.pageSize - Alias for limit (for backward compatibility)
 *
 * @example
 * // Simple query with field selection
 * queryCollection('users', env, {
 *   select: ['name', 'email', 'age'],
 *   where: [['age', '>=', 18]],
 *   limit: 10
 * })
 *
 * // Query with pagination
 * queryCollection('anamnesis', env, {
 *   where: [['completed', '==', false]],
 *   orderBy: { field: 'createdAt', direction: 'desc' },
 *   offset: 20,
 *   limit: 10
 * })
 *
 * // Query with cursor pagination
 * queryCollection('products', env, {
 *   orderBy: 'price',
 *   startAt: lastDocument,
 *   limit: 20
 * })
 */
export async function queryCollection(collection, env, options = {}) {
	const database = getDb(env);
	const ref = database.ref(collection);

	// If we have any query options, use query()
	const hasQueryOptions =
		options.select ||
		options.where ||
		options.orderBy ||
		options.startAt ||
		options.endAt ||
		options.offset ||
		options.limit ||
		options.pageSize;

	if (hasQueryOptions) {
		const queryOptions = {
			select: options.select,
			where: options.where,
			orderBy: options.orderBy,
			startAt: options.startAt,
			endAt: options.endAt,
			offset: options.offset,
			limit: options.limit || options.pageSize || 50,
		};

		// Remove undefined values
		Object.keys(queryOptions).forEach((key) => queryOptions[key] === undefined && delete queryOptions[key]);

		const query = ref.query(queryOptions);
		const results = await query.run();

		return results.map((doc) => ({
			...doc,
			id: doc.__meta__.id,
		}));
	}

	// Otherwise, just list all documents
	const pageSize = options.pageSize || 50;
	const list = await ref.list(pageSize);

	return list.docs.map((doc) => ({
		...doc,
		id: doc.__meta__.id,
	}));
}

// New helper function for specific queries
export async function queryByField(collection, field, value, env) {
	const database = getDb(env);
	const ref = database.ref(collection);

	const query = ref.query({
		where: [[field, '==', value]],
		limit: 1,
	});

	const results = await query.run(); // Execute the query
	return results.length > 0
		? {
				...results[0],
				id: results[0].__meta__.id,
		  }
		: null;
}

/**
 * Helper function for paginated queries
 * Returns results and the last document for cursor-based pagination
 *
 * @example
 * const { results, lastDoc } = await queryPaginated('users', env, {
 *   where: [['active', '==', true]],
 *   orderBy: 'createdAt',
 *   limit: 20
 * });
 *
 * // Next page
 * const { results: nextPage } = await queryPaginated('users', env, {
 *   where: [['active', '==', true]],
 *   orderBy: 'createdAt',
 *   startAt: lastDoc,
 *   limit: 20
 * });
 */
export async function queryPaginated(collection, env, options = {}) {
	const results = await queryCollection(collection, env, options);

	return {
		results,
		lastDoc: results.length > 0 ? results[results.length - 1] : null,
		hasMore: results.length === (options.limit || options.pageSize || 50),
	};
}

/**
 * Count documents matching a query (Note: this still fetches documents, just returns count)
 * For large collections, consider adding a counter field instead
 */
export async function countDocuments(collection, env, options = {}) {
	// Only select the ID to minimize data transfer
	const results = await queryCollection(collection, env, {
		...options,
		select: [], // Empty select returns minimal data
		limit: options.limit || 1000, // Be careful with large collections
	});

	return results.length;
}

// Export database instance getter for direct use
export { getDb as getDatabase };
