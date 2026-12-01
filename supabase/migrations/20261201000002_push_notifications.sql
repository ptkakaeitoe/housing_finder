begin;

-- One row per browser/device a user enabled notifications on.
create table public.push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  locale text not null default 'en' check (locale in ('en','th','my','zh')),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
create policy "Own push subscriptions" on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Active accounts only" on public.push_subscriptions as restrictive for all to authenticated
  using (public.has_active_account()) with check (public.has_active_account());

-- Each event is sent at most once, so the notify route can't be used to spam someone.
-- Server-only (service role); no client access.
create table public.push_notifications_sent (
  event text not null,
  entity_id uuid not null,
  state text not null,
  sent_at timestamptz not null default now(),
  primary key (event, entity_id, state)
);
alter table public.push_notifications_sent enable row level security;
revoke all on public.push_notifications_sent from anon, authenticated;

notify pgrst, 'reload schema';
commit;
