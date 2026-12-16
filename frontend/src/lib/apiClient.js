import { supabase } from './supabase';

const rawApiUrl = import.meta.env.VITE_API_URL?.trim();
export const apiBaseUrl = rawApiUrl ? rawApiUrl.replace(/\/+$/, '') : '';
export const isApiConfigured = Boolean(apiBaseUrl);

export async function apiRequest(method, path, body = null) {
  if (!isApiConfigured || !supabase) {
    throw new Error('FastAPI URL or Supabase auth not configured');
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  const token = session?.access_token;
  if (!token) {
    throw new Error('Not authenticated');
  }

  const res = await fetch(`${apiBaseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(25000) : undefined,
  });

  if (!res.ok) {
    let msg = `API error (${res.status})`;
    try {
      const errJson = await res.json();
      msg = errJson.detail || errJson.message || msg;
      if (Array.isArray(msg)) {
        msg = msg.map((m) => m.msg || JSON.stringify(m)).join(', ');
      }
    } catch {
      // ignore non-json error
    }
    const apiErr = new Error(msg);
    apiErr.status = res.status;
    throw apiErr;
  }

  if (res.status === 204) return null;
  return res.json();
}
