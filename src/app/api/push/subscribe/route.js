import { adminClient, requireCaller } from '../../../../lib/server/supabaseServer';
import { isLocale } from '../../../../lib/i18n/config';

// Saves this device's push subscription for the signed-in user. Uses the service role
// so a shared device that changes account moves the subscription to the new owner.
export async function POST(request) {
  const caller = await requireCaller(request);
  if (caller.response) return caller.response;
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid request.' }, { status: 400 }); }
  const endpoint = body?.subscription?.endpoint;
  const p256dh = body?.subscription?.keys?.p256dh;
  const auth = body?.subscription?.keys?.auth;
  if (typeof endpoint !== 'string' || !endpoint.startsWith('https://') || endpoint.length > 1000 || typeof p256dh !== 'string' || typeof auth !== 'string') {
    return Response.json({ error: 'Invalid subscription.' }, { status: 400 });
  }
  const { error } = await adminClient().from('push_subscriptions').upsert({
    endpoint, p256dh, auth, user_id: caller.user.id, locale: isLocale(body?.locale) ? body.locale : 'en',
  });
  if (error) { console.error('Saving push subscription failed:', error); return Response.json({ error: 'Could not save this device.' }, { status: 500 }); }
  return Response.json({ ok: true });
}

export async function DELETE(request) {
  const caller = await requireCaller(request);
  if (caller.response) return caller.response;
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid request.' }, { status: 400 }); }
  if (typeof body?.endpoint !== 'string') return Response.json({ error: 'Invalid request.' }, { status: 400 });
  await adminClient().from('push_subscriptions').delete().eq('endpoint', body.endpoint).eq('user_id', caller.user.id);
  return Response.json({ ok: true });
}
