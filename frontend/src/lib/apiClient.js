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
      const err = await res.json();
      msg = err.detail || err.message || msg;
    } catch {
      // ignore non-json error
    }
    throw new Error(msg);
  }

  if (res.status === 204) return null;
  return res.json();
}
