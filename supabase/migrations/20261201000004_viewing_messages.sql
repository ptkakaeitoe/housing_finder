begin;

-- Chat between the student and the landlord of a viewing request, available once the
-- landlord has accepted it. Each request is one conversation.
create table public.viewing_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.viewing_requests(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index viewing_messages_request_idx on public.viewing_messages(request_id, created_at);

-- True when the caller is the student or the landlord of this request.
create function public.is_viewing_participant(request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.viewing_requests vr join public.listings l on l.id = vr.listing_id
    where vr.id = request and (vr.student_id = auth.uid() or l.landlord_id = auth.uid())
  );
$$;
revoke all on function public.is_viewing_participant(uuid) from public;
grant execute on function public.is_viewing_participant(uuid) to authenticated;

alter table public.viewing_messages enable row level security;
revoke all on public.viewing_messages from anon, authenticated;
grant select, insert on public.viewing_messages to authenticated;
create policy "Participants read messages" on public.viewing_messages for select to authenticated
  using (public.is_viewing_participant(request_id));
create policy "Participants send on accepted viewings" on public.viewing_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid()) and public.is_viewing_participant(request_id)
    and exists (select 1 from public.viewing_requests vr where vr.id = request_id and vr.status = 'accepted')
  );
create policy "Active accounts only" on public.viewing_messages as restrictive for all to authenticated
  using (public.has_active_account()) with check (public.has_active_account());

-- The other person in the conversation: id (for their avatar), name and role, for the chat header.
create function public.viewing_chat_partner(request uuid)
returns table(partner_id uuid, full_name text, role text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.role
  from public.viewing_requests vr
  join public.listings l on l.id = vr.listing_id
  join public.profiles p on p.id = case when vr.student_id = auth.uid() then l.landlord_id else vr.student_id end
  where vr.id = request and (vr.student_id = auth.uid() or l.landlord_id = auth.uid());
$$;
revoke all on function public.viewing_chat_partner(uuid) from public;
grant execute on function public.viewing_chat_partner(uuid) to authenticated;

-- Deliver new messages live to the open chat (Supabase Realtime respects the RLS above).
alter publication supabase_realtime add table public.viewing_messages;

notify pgrst, 'reload schema';
commit;
