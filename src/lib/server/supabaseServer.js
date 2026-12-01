import { createClient } from '@supabase/supabase-js';

// Server-only helpers for API routes. Never import this from client components.
const options = { auth: { persistSession: false, autoRefreshToken: false } };

export function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase service role is not configured.');
  return createClient(url, key, options);
}

// Resolves the signed-in, active caller from the request's Bearer token.
// Returns { user, profile } or { response } with the error to send back.
export async function requireCaller(request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !anonKey) return { response: Response.json({ error: 'Server is not configured.' }, { status: 503 }) };
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return { response: Response.json({ error: 'Sign in first.' }, { status: 401 }) };
  const { data, error } = await createClient(url, anonKey, options).auth.getUser(token);
  if (error || !data.user) return { response: Response.json({ error: 'Your session is invalid. Sign in again.' }, { status: 401 }) };
  const { data: profile } = await adminClient().from('profiles').select('id,role,account_status').eq('id', data.user.id).maybeSingle();
  if (!profile || profile.account_status !== 'active') return { response: Response.json({ error: 'Account unavailable.' }, { status: 403 }) };
  return { user: data.user, profile };
}
