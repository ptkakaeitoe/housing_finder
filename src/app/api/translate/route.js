import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

// Translates a saved listing's title and description and stores the result.
// It never accepts free text, so the paid API only ever translates the caller's own
// listings, and it skips the call when the English text hasn't changed.
const TARGETS = { th: 'th', my: 'my', zh: 'zh-CN' };
const clientOptions = { auth: { persistSession: false, autoRefreshToken: false } };

async function translateText(text, target, apiKey) {
  if (!text) return '';
  const response = await fetch(`https://translation.googleapis.com/language/translate/v2?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: text, target, format: 'text' }),
  });
  if (!response.ok) throw new Error(`Translation request failed (${response.status})`);
  const data = await response.json();
  return data?.data?.translations?.[0]?.translatedText ?? '';
}

const sourceHash = (title, description) => createHash('sha256').update(`${title}\n${description}`).digest('hex');

export async function POST(request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const apiKey = process.env.GOOGLE_TRANSLATE_API_KEY;
  if (!url || !anonKey || !serviceKey || !apiKey) {
    console.error('Listing translation is not configured: check Supabase and GOOGLE_TRANSLATE_API_KEY env vars.');
    return Response.json({ error: 'Translation is not configured on the server.' }, { status: 503 });
  }

  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return Response.json({ error: 'Sign in to translate listings.' }, { status: 401 });
  const userClient = createClient(url, anonKey, { ...clientOptions, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: auth, error: authError } = await userClient.auth.getUser(token);
  if (authError || !auth.user) return Response.json({ error: 'Your session is invalid. Sign in again.' }, { status: 401 });

  let body;
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid request.' }, { status: 400 }); }
  const listingId = typeof body?.listingId === 'string' ? body.listingId : '';
  if (!/^[0-9a-f-]{36}$/i.test(listingId)) return Response.json({ error: 'Invalid listing.' }, { status: 400 });

  // Read through the caller's own session so RLS decides what they can see, then require ownership.
  const { data: listing } = await userClient.from('listings')
    .select('id,landlord_id,title,description,translation_source').eq('id', listingId).maybeSingle();
  if (!listing || listing.landlord_id !== auth.user.id) return Response.json({ error: 'Listing not found.' }, { status: 404 });

  const hash = sourceHash(listing.title, listing.description);
  if (listing.translation_source === hash) return Response.json({ translated: false });

  try {
    const update = { translation_source: hash };
    for (const [locale, target] of Object.entries(TARGETS)) {
      const [title, description] = await Promise.all([
        translateText(listing.title, target, apiKey),
        translateText(listing.description, target, apiKey),
      ]);
      update[`title_${locale}`] = title || null;
      update[`description_${locale}`] = description || null;
    }
    // Only store if the text is still what was translated (the landlord may have saved again meanwhile).
    const admin = createClient(url, serviceKey, clientOptions);
    const { data: current, error: readError } = await admin.from('listings').select('title,description').eq('id', listing.id).maybeSingle();
    if (readError) throw readError;
    if (!current || sourceHash(current.title, current.description) !== hash) return Response.json({ translated: false });
    const { error: saveError } = await admin.from('listings').update(update).eq('id', listing.id);
    if (saveError) throw saveError;
    return Response.json({ translated: true });
  } catch (error) {
    console.error('Listing translation failed:', error);
    return Response.json({ error: 'Translation failed. The English text is shown until it succeeds.' }, { status: 502 });
  }
}
