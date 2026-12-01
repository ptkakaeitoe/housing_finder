begin;

-- A student may have only one active viewing per home: no new request while one is
-- pending, or accepted for a time that hasn't passed yet. After an accepted viewing has
-- taken place (or a request was declined) they can request again.
drop policy "Students request viewings" on public.viewing_requests;
create policy "Students request viewings" on public.viewing_requests for insert to authenticated with check (
  student_id = (select auth.uid()) and status = 'pending' and preferred_at > now() and
  exists(select 1 from public.profiles where id = (select auth.uid()) and role = 'student') and
  exists(select 1 from public.listings where id = listing_id and status = 'published') and
  not exists(
    select 1 from public.viewing_requests existing
    where existing.listing_id = viewing_requests.listing_id and existing.student_id = (select auth.uid())
      and (existing.status = 'pending' or (existing.status = 'accepted' and existing.preferred_at > now()))
  )
);

notify pgrst, 'reload schema';
commit;
