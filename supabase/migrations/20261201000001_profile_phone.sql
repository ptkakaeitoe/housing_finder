begin;

-- Phone number collected at registration. Stored as digits with an optional leading +
-- (e.g. +66812345678 or 0812345678). Visible only to the account owner and admins,
-- like the rest of the profile row.
alter table public.profiles add column phone text
  check (phone is null or phone ~ '^\+?[0-9]{8,15}$');

-- Users may edit their own phone number, alongside their name.
grant update(full_name, phone) on public.profiles to authenticated;

-- Save the phone number passed in sign-up metadata. An invalid value is dropped
-- rather than failing the whole sign-up; the app validates it before sending.
create or replace function public.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cleaned text := regexp_replace(coalesce(new.raw_user_meta_data->>'phone', ''), '[^0-9+]', '', 'g');
begin
  insert into public.profiles(id, full_name, role, phone)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''),
    case when new.raw_user_meta_data->>'role' = 'landlord' then 'landlord' else 'student' end,
    case when cleaned ~ '^\+?[0-9]{8,15}$' then cleaned end);
  return new;
end; $$;

notify pgrst, 'reload schema';
commit;
