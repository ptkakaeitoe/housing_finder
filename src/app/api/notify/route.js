import { sendNotification, setVapidDetails } from 'web-push';
import { adminClient, requireCaller } from '../../../lib/server/supabaseServer';
import { INTL_LOCALES } from '../../../lib/i18n/config';
import en from '../../../lib/i18n/dictionaries/en.json';
import th from '../../../lib/i18n/dictionaries/th.json';
import my from '../../../lib/i18n/dictionaries/my.json';
import zh from '../../../lib/i18n/dictionaries/zh.json';

// Sends a push notification after something happens in the app. The client only says
// which event and record; the server checks the caller was allowed to cause it, reads
// the current state, picks the recipient and sends each event at most once.
const dictionaries = { en, th, my, zh };
const UUID = /^[0-9a-f-]{36}$/i;

function text(locale, key, vars = {}) {
  const value = dictionaries[locale]?.push?.[key] ?? en.push[key] ?? key;
  return value.replace(/\{\{(\w+)\}\}/g, (match, name) => (vars[name] !== undefined ? String(vars[name]) : match));
}
const homeTitle = (listing, locale) => (locale !== 'en' && listing?.[`title_${locale}`]) || listing?.title || '';
const formatDate = (value, locale) => new Intl.DateTimeFormat(INTL_LOCALES[locale] ?? 'en', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok',
}).format(new Date(value));

// Work out who gets what for each event, after checking the caller's permission.
async function resolveEvent(db, event, id, caller) {
  if (event === 'test') {
    return { recipient: caller.user.id, url: '/profile', tag: 'test', message: (locale) => ({ title: text(locale, 'testTitle'), body: text(locale, 'testBody') }) };
  }
  if (!UUID.test(id ?? '')) return null;

  if (event === 'viewing_requested' || event === 'viewing_status') {
    const { data: request } = await db.from('viewing_requests')
      .select('id,student_id,status,preferred_at,listings(landlord_id,title,title_th,title_my,title_zh)').eq('id', id).maybeSingle();
    const listing = request?.listings;
    if (!request || !listing) return null;
    if (event === 'viewing_requested') {
      if (request.student_id !== caller.user.id || request.status !== 'pending') return null;
      return {
        recipient: listing.landlord_id, state: 'pending', url: '/landlord-appointments', tag: `viewing-${id}`,
        message: (locale) => ({ title: text(locale, 'viewingRequestedTitle'), body: text(locale, 'viewingRequestedBody', { home: homeTitle(listing, locale), date: formatDate(request.preferred_at, locale) }) }),
      };
    }
    if (listing.landlord_id !== caller.user.id || !['accepted', 'declined'].includes(request.status)) return null;
    const accepted = request.status === 'accepted';
    return {
      recipient: request.student_id, state: request.status, url: '/appointments', tag: `viewing-${id}`,
      message: (locale) => ({
        title: text(locale, accepted ? 'viewingAcceptedTitle' : 'viewingDeclinedTitle'),
        body: text(locale, accepted ? 'viewingAcceptedBody' : 'viewingDeclinedBody', { home: homeTitle(listing, locale), date: formatDate(request.preferred_at, locale) }),
      }),
    };
  }

  if (event === 'message') {
    const { data: message } = await db.from('viewing_messages')
      .select('id,sender_id,body,request_id,viewing_requests(student_id,listings(landlord_id))').eq('id', id).maybeSingle();
    const request = message?.viewing_requests;
    if (!message || !request || message.sender_id !== caller.user.id) return null;
    const recipient = message.sender_id === request.student_id ? request.listings?.landlord_id : request.student_id;
    if (!recipient) return null;
    const { data: sender } = await db.from('profiles').select('full_name').eq('id', message.sender_id).maybeSingle();
    const preview = message.body.length > 140 ? `${message.body.slice(0, 137)}…` : message.body;
    return {
      recipient, state: 'sent', url: `/viewings/${message.request_id}/chat`, tag: `chat-${message.request_id}`,
      message: (locale) => ({ title: text(locale, 'messageTitle', { name: sender?.full_name || text(locale, 'someone') }), body: preview }),
    };
  }

  if (event === 'verification_reviewed') {
    if (caller.profile.role !== 'admin') return null;
    const { data: verification } = await db.from('verification_requests').select('id,landlord_id,status').eq('id', id).maybeSingle();
    if (!verification || !['approved', 'rejected'].includes(verification.status)) return null;
    const approved = verification.status === 'approved';
    return {
      recipient: verification.landlord_id, state: verification.status, url: '/profile#verification', tag: `verification-${id}`,
      message: (locale) => ({ title: text(locale, approved ? 'verificationApprovedTitle' : 'verificationRejectedTitle'), body: text(locale, approved ? 'verificationApprovedBody' : 'verificationRejectedBody') }),
    };
  }
  return null;
}

export async function POST(request) {
  const { NEXT_PUBLIC_VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = process.env;
  if (!publicKey || !privateKey || !subject) {
    console.error('Push notifications are not configured: set the VAPID env vars.');
    return Response.json({ error: 'Notifications are not configured.' }, { status: 503 });
  }
  const caller = await requireCaller(request);
  if (caller.response) return caller.response;
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid request.' }, { status: 400 }); }

  const db = adminClient();
  const target = await resolveEvent(db, String(body?.event ?? ''), body?.id, caller);
  if (!target) return Response.json({ error: 'Nothing to notify.' }, { status: 404 });

  // Record the event first; a duplicate means it was already sent.
  if (target.state) {
    const { error } = await db.from('push_notifications_sent').insert({ event: String(body.event), entity_id: body.id, state: target.state });
    if (error?.code === '23505') return Response.json({ sent: 0, duplicate: true });
    if (error) { console.error('Recording push notification failed:', error); return Response.json({ error: 'Could not send.' }, { status: 500 }); }
  }

  const { data: subscriptions } = await db.from('push_subscriptions').select('endpoint,p256dh,auth,locale').eq('user_id', target.recipient);
  setVapidDetails(subject, publicKey, privateKey);
  let sent = 0;
  await Promise.all((subscriptions ?? []).map(async (subscription) => {
    const payload = JSON.stringify({ ...target.message(subscription.locale), url: target.url, tag: target.tag });
    try {
      await sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, payload, { TTL: 86400 });
      sent += 1;
    } catch (error) {
      // 404/410: the browser dropped this subscription, so forget it.
      if (error?.statusCode === 404 || error?.statusCode === 410) await db.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint);
      else console.error('Push send failed:', error?.statusCode, error?.body ?? error?.message);
    }
  }));
  return Response.json({ sent });
}
