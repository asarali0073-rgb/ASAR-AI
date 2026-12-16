import * as SecureStore from './secureStore';

const ENV_API = process.env.EXPO_PUBLIC_API_URL; // fallback; the token lives in SecureStore, never in the bundle (NFR-03)

export async function connection() {
  const token = await SecureStore.getItemAsync('api_token');
  const base = ((await SecureStore.getItemAsync('api_url')) || ENV_API || '').replace(/\/+$/, '');
  if (!token) throw new Error('The assistant isn’t connected yet. Open More and paste the access token from backend/.env.');
  if (!base) throw new Error('The assistant has no server address. Open More and enter it.');
  return { base, token };
}

/** Checks address, token and AI key without making a model call. */
export async function checkConnection(): Promise<{ ok: boolean; text: string }> {
  try {
    const { base, token } = await connection();
    const r = await fetch(`${base}/health`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
    if (!r) return { ok: false, text: `No answer from ${base}. Check that the backend is running.` };
    if (r.status === 401 || r.status === 403) return { ok: false, text: 'The server rejected this access token.' };
    const d = await r.json().catch(() => null);
    if (!r.ok || !d) return { ok: false, text: `The server returned an error (${r.status}).` };
    return d.configured ? { ok: true, text: `Connected. Using ${d.model}.` } : { ok: false, text: `Connected, but the server has no ${d.provider} API key. Add it to backend/.env.` };
  } catch (e: any) { return { ok: false, text: e.message }; }
}
