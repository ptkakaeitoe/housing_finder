begin;

-- 1. Suspended landlords: hide their listings and stop new viewing requests and saves.
-- Security definer so anonymous visitors can evaluate it without reading profiles.
create function public.landlord_is_active(landlord uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = landlord and account_status = 'active');
$$;
revoke all on function public.landlord_is_active(uuid) from public;
grant execute on function public.landlord_is_active(uuid) to anon, authenticated;

drop policy "Published listings are public" on public.listings;
create policy "Published listings are public" on public.listings for select to anon, authenticated
using (status = 'published' and public.landlord_is_active(landlord_id));

-- 2. Translations are written only by the server (/api/translate with the service role).
-- translation_source records which title/description the stored translations came from.
alter table public.listings
  add column translation_source text,
  add constraint listing_description_length check (char_length(description) <= 5000) not valid;

revoke insert, update on public.listings from authenticated;
grant insert (landlord_id, title, property_type, monthly_rent, address, latitude, longitude, description,
  image_path, image_paths, status, university_id, lease_duration_months, security_deposit, van_service,
  van_details, electricity_billing, electricity_rate, water_billing, water_rate, internet_billing, internet_rate)
  on public.listings to authenticated;
grant update (title, property_type, monthly_rent, address, latitude, longitude, description,
  image_path, image_paths, status, university_id, lease_duration_months, security_deposit, van_service,
  van_details, electricity_billing, electricity_rate, water_billing, water_rate, internet_billing, internet_rate)
  on public.listings to authenticated;

-- Changing the English text clears translations so readers see the current English
-- instead of an outdated translation until the server translates again.
create function public.clear_stale_translations() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.title, new.description) is distinct from (old.title, old.description)
     and new.translation_source is not distinct from old.translation_source then
    new.title_th := null; new.title_my := null; new.title_zh := null;
    new.description_th := null; new.description_my := null; new.description_zh := null;
    new.translation_source := null;
  end if;
  return new;
end; $$;
revoke all on function public.clear_stale_translations() from public;
create trigger clear_stale_translations before update on public.listings
for each row execute function public.clear_stale_translations();

-- Machine translations are derived data: writing them must not undo an admin's review.
create or replace function public.reset_listing_review() returns trigger
language plpgsql security definer set search_path = '' as $$
declare derived text[] := array['status','created_at','translation_source',
  'title_th','title_my','title_zh','description_th','description_my','description_zh'];
begin
  if (to_jsonb(new) - derived) is distinct from (to_jsonb(old) - derived) then
    delete from public.listing_reviews where listing_id = new.id;
  end if;
  return new;
end;
$$;

-- 3. Viewing requests: one pending request per student per home, a sane date range,
-- and landlords can't accept past or overlapping viewings.
update public.viewing_requests vr set status = 'declined'
where vr.status = 'pending' and exists (
  select 1 from public.viewing_requests newer
  where newer.listing_id = vr.listing_id and newer.student_id = vr.student_id and newer.status = 'pending'
    and (newer.created_at, newer.id) > (vr.created_at, vr.id)
);
create unique index viewing_requests_one_pending_idx on public.viewing_requests(listing_id, student_id) where status = 'pending';
alter table public.viewing_requests
  add constraint viewing_requests_within_year check (preferred_at < created_at + interval '1 year') not valid;

create or replace function public.set_viewing_status(request_id uuid, next_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare target public.viewing_requests;
begin
  if not public.has_active_account() then raise exception 'Account suspended or unavailable'; end if;
  if next_status not in ('accepted','declined') then raise exception 'Invalid status'; end if;
  select vr.* into target from public.viewing_requests vr
  where vr.id = request_id and vr.status = 'pending' and exists (
    select 1 from public.listings l where l.id = vr.listing_id and l.landlord_id = auth.uid()
  ) for update;
  if not found then raise exception 'Request not found or access denied'; end if;
  if next_status = 'accepted' then
    if target.preferred_at <= now() then raise exception 'This viewing time has already passed'; end if;
    if exists (
      select 1 from public.viewing_requests other
      where other.listing_id = target.listing_id and other.id <> target.id and other.status = 'accepted'
        and abs(extract(epoch from other.preferred_at - target.preferred_at)) < 1800
    ) then raise exception 'Another viewing is already accepted within 30 minutes of this time'; end if;
  end if;
  update public.viewing_requests set status = next_status where id = target.id;
end; $$;

-- 4. Landlord verification: one pending request at a time. The badge needs an approval
-- made after the last profile rename, so renaming drops it; resubmitting no longer hides it.
update public.verification_requests v set status = 'rejected', reviewed_at = now()
where v.status = 'pending' and exists (
  select 1 from public.verification_requests newer
  where newer.landlord_id = v.landlord_id and newer.status = 'pending'
    and (newer.created_at, newer.id) > (v.created_at, v.id)
);
create unique index verification_requests_one_pending_idx on public.verification_requests(landlord_id) where status = 'pending';

alter table public.profiles add column name_changed_at timestamptz;
create function public.track_name_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.full_name is distinct from old.full_name then new.name_changed_at := now(); end if;
  return new;
end; $$;
revoke all on function public.track_name_change() from public;
create trigger track_name_change before update on public.profiles
for each row execute function public.track_name_change();

create or replace function public.listing_poster(listing_id uuid)
returns table(full_name text, verified boolean)
language sql stable security definer set search_path = '' as $$
  select p.full_name, exists (
    select 1 from public.verification_requests v
    where v.landlord_id = p.id and v.status = 'approved'
      and coalesce(v.reviewed_at, v.created_at) >= coalesce(p.name_changed_at, '-infinity'::timestamptz)
  )
  from public.listings l join public.profiles p on p.id = l.landlord_id
  where l.id = listing_id and (
    (l.status = 'published' and p.account_status = 'active') or l.landlord_id = auth.uid() or public.is_admin()
  );
$$;

-- 5. Admins can remove photos of listings they delete.
create policy "Admins delete listing images" on storage.objects for delete to authenticated using (
  bucket_id = 'listing-images' and public.is_admin()
);

-- 6. Cascading listing deletes look up saves by listing.
create index saved_listings_listing_idx on public.saved_listings(listing_id);

notify pgrst, 'reload schema';
commit;
