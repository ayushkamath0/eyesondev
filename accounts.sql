-- Optional, standalone Supabase Free project only. Never run on the feed database.
begin;
create table public.study_profiles (
 owner uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 revision integer not null check (revision > 0),
 data jsonb not null check (jsonb_typeof(data)='object' and octet_length(data::text)<=524288)
);
alter table public.study_profiles enable row level security;
revoke all on public.study_profiles from public, anon, authenticated;
grant select, insert(revision,data), update(revision,data) on public.study_profiles to authenticated;
create policy own_learning on public.study_profiles for all to authenticated
 using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

-- No user-controlled target. Remove the login and its profile in one transaction.
create function public.erase_study_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
 delete from auth.users where id = auth.uid();
 if not found then raise exception 'No active user'; end if;
end;
$$;
revoke all on function public.erase_study_account() from public,anon;
grant execute on function public.erase_study_account() to authenticated;
commit;
-- To retire this feature, first disable sign-ins and export any needed user data.
-- In a maintenance transaction, drop the function and table. This erases synced progress.
