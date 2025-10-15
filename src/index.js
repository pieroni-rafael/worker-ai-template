import { DurableObject } from 'cloudflare:workers';
import { ChatAgent } from './ChatAgent.js';
import { Hono } from 'hono';
import { getAgentByName } from 'agents';

/**
 * Cloudflare Worker AI Template
 * 
 * This template provides:
 * - AI-powered chat functionality via ChatAgent Durable Object
 * - OpenAI integration ready (set OPENAI_API_KEY secret)
 * - Hono router for HTTP endpoints
 * - CORS support for frontend integration
 *
 * Quick start:
 * - Run `npm run dev` for development server
 * - Run `npm run deploy` to publish
 * - Set API key: `npx wrangler secret put OPENAI_API_KEY`
 *
 * Learn more: https://developers.cloudflare.com/durable-objects
 */

/**
 * Environment bindings from wrangler.jsonc
 *
 * @typedef {Object} Env
 * @property {DurableObjectNamespace} CHAT_AGENT - The ChatAgent Durable Object namespace
 * @property {string} OPENAI_API_KEY - OpenAI API key (set via wrangler secret)
 */

// Re-export ChatAgent so that Wrangler registers it as a Durable Object
export { ChatAgent };

// --------------------------------------------------
// Hono Router
// --------------------------------------------------

const app = new Hono();

// Middleware to reduce unnecessary logging
app.use('*', async (c, next) => {
	// Skip logging for OPTIONS requests (CORS preflight)
	if (c.req.method === 'OPTIONS') {
		return next();
	}

	// Continue with normal processing
	return next();
});

// Basic health route
app.get('/', () => new Response('OK'));

// Version endpoint - customize this for your app
app.options('/version', (c) => {
	return new Response(null, {
		status: 204,
		headers: {
			'Access-Control-Allow-Origin': '*',
			'Access-Control-Allow-Methods': 'GET, OPTIONS',
			'Access-Control-Allow-Headers': 'Content-Type',
			'Access-Control-Max-Age': '86400',
		},
	});
});

app.get('/version', (c) => {
	// TODO: Update version and features for your app
	const CURRENT_VERSION = '1.0.0';

	return c.json(
		{
			version: CURRENT_VERSION,
			timestamp: Date.now(),
			features: ['AI-powered chat', 'Durable Objects storage', 'OpenAI integration'],
		},
		{
			status: 200,
			headers: {
				'Access-Control-Allow-Origin': '*',
				'Access-Control-Allow-Methods': 'GET, OPTIONS',
				'Access-Control-Allow-Headers': 'Content-Type',
				'Cache-Control': 'no-cache, no-store, must-revalidate',
			},
		}
	);
});

// Route all methods (GET, POST, etc.) for chat to the appropriate ChatAgent instance
// Include all sub-paths like /chat/:id/tasks, /chat/:id/schedule, etc.
app.all('/chat/:id/*', async (c) => {
	const id = c.req.param('id');
	if (!id) {
		return Response.json({ error: 'missing id' }, { status: 400 });
	}

	// Create or retrieve the ChatAgent instance by name
	const agentHandle = await getAgentByName(c.env.CHAT_AGENT, id);

	// Forward the original request (including body / method) to the Agent
	return agentHandle.fetch(c.req.raw);
});

// Also handle the base /chat/:id route
app.all('/chat/:id', async (c) => {
	const id = c.req.param('id');
	if (!id) {
		return Response.json({ error: 'missing id' }, { status: 400 });
	}

	// Create or retrieve the ChatAgent instance by name
	const agentHandle = await getAgentByName(c.env.CHAT_AGENT, id);

	// Forward the original request (including body / method) to the Agent
	return agentHandle.fetch(c.req.raw);
});

// Example: Add your custom routes here
// app.get('/api/custom', async (c) => {
//   return c.json({ message: 'Custom endpoint' });
// });

export default {
	fetch: (request, env, ctx) => app.fetch(request, env, ctx),
};
