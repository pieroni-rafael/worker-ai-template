let CREDS;
export function initGcp(env) {
	if (CREDS) return;
	CREDS = {
		client_email: env.GOOGLE_CLIENT_EMAIL,
		private_key: env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n'),
		project_id: env.GOOGLE_PROJECT_ID,
	};
	console.log('GCP creds initialized', { hasEmail: !!CREDS.client_email, keyChars: CREDS.private_key.length, project: CREDS.project_id });
}

const SCOPE = 'https://www.googleapis.com/auth/datastore';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

let cachedToken = null;
let cachedExpiry = 0;

export async function getAccessToken() {
	const now = Math.floor(Date.now() / 1000);
	if (cachedToken && now < cachedExpiry - 60) {
		return cachedToken; // return cached until 1 min before expiry
	}

	if (!CREDS) throw new Error('GCP credentials not initialized');

	const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
	const iat = now;
	const exp = now + 3600; // 1h
	const payload = base64url(
		JSON.stringify({
			iss: CREDS.client_email,
			scope: SCOPE,
			aud: TOKEN_URL,
			iat,
			exp,
		})
	);
	const unsignedJwt = `${header}.${payload}`;
	console.log('Signing JWT for service account');
	const keyData = pemToArrayBuffer(CREDS.private_key);
	const cryptoKey = await crypto.subtle.importKey('pkcs8', keyData, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
	const signature = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', cryptoKey, new TextEncoder().encode(unsignedJwt)));
	const jwt = `${unsignedJwt}.${arrayBufferToBase64url(signature)}`;

	const res = await fetch(TOKEN_URL, {
		method: 'POST',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
			assertion: jwt,
		}).toString(),
	});
	if (!res.ok) {
		const errTxt = await res.text();
		console.error('Token fetch error', res.status, errTxt);
		throw new Error('Failed to fetch access token');
	}
	const data = await res.json();
	cachedToken = data.access_token;
	cachedExpiry = now + data.expires_in;
	return cachedToken;
}

function base64url(str) {
	return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function arrayBufferToBase64url(buffer) {
	let binary = '';
	const bytes = new Uint8Array(buffer);
	for (let b of bytes) binary += String.fromCharCode(b);
	return base64url(binary);
}

function pemToArrayBuffer(pem) {
	const b64 = pem.replace(/-----\w+ PRIVATE KEY-----/g, '').replace(/\s+/g, '');
	const binary = atob(b64);
	const len = binary.length;
	const bytes = new Uint8Array(len);
	for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
	return bytes.buffer;
}
