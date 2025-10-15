/**
 * Generate a unique ID combining random characters, timestamp, and seed
 * @param {number} length - Total length of the ID (default: 28)
 * @returns {string} - Generated unique ID
 */
export function generateId(length = 28) {
	const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
	const timestamp = Date.now().toString(36);
	const seed = Math.random().toString(36).substring(2);

	// Start with timestamp and seed
	let id = timestamp + seed;

	// Fill remaining length with random characters
	while (id.length < length) {
		id += chars.charAt(Math.floor(Math.random() * chars.length));
	}

	// If too long, trim to desired length
	if (id.length > length) {
		id = id.substring(0, length);
	}

	// Shuffle the ID to mix timestamp, seed, and random chars
	return shuffleString(id);
}

/**
 * Shuffle a string to randomize character positions
 * @param {string} str - String to shuffle
 * @returns {string} - Shuffled string
 */
function shuffleString(str) {
	const arr = str.split('');
	for (let i = arr.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[arr[i], arr[j]] = [arr[j], arr[i]];
	}
	return arr.join('');
}

// Parse natural language time to seconds
export function parseTimeToSeconds(timeString) {
	// Convert to lowercase and remove extra spaces
	const normalized = timeString.toLowerCase().trim();

	// Regex patterns for different time formats
	const patterns = [
		// "X seconds/second/segundos/segundo"
		{ regex: /(\d+)\s*(seconds?|segundos?|seg)/i, multiplier: 1 },
		// "X minutes/minute/minutos/minuto/min"
		{ regex: /(\d+)\s*(minutes?|minutos?|min)/i, multiplier: 60 },
		// "X hours/hour/horas/hora/hr"
		{ regex: /(\d+)\s*(hours?|horas?|hr)/i, multiplier: 3600 },
		// "X and a half hours/horas"
		{ regex: /(\d+\.5)\s*(hours?|horas?)/i, multiplier: 3600 },
		// "half hour/meia hora"
		{ regex: /(half|meia)\s*(hour|hora)/i, value: 1800 },
	];

	for (const pattern of patterns) {
		const match = normalized.match(pattern.regex);
		if (match) {
			if (pattern.value) {
				return pattern.value;
			}
			const number = parseFloat(match[1]);
			return Math.round(number * pattern.multiplier);
		}
	}

	// If no pattern matches, try to parse as a simple number (assume minutes)
	const simpleNumber = parseFloat(normalized);
	if (!isNaN(simpleNumber)) {
		return Math.round(simpleNumber * 60);
	}

	// Default to 5 minutes if can't parse
	return 300;
}
