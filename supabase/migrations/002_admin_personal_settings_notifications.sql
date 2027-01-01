-- AutoAdmin only. Run once in Supabase SQL Editor before installing this patch.
-- Does not modify mobile profiles, requests, messages, or their RLS policies.
begin;

alter table public.admin_profiles add column if not exists phone text;

create table if not exists public.auto_admin_notification_state (
  user_id uuid not null references public.admin_profiles(user_id) on delete cascade,
  event_id text not null check (char_length(event_id) between 1 and 240),
  read_at timestamptz,
  archived_at timestamptz,
  primary key (user_id, event_id)
);
alter table public.auto_admin_notification_state enable row level security;
revoke all on public.auto_admin_notification_state from anon, authenticated;
grant select, insert, update, delete on public.auto_admin_notification_state to service_role;

-- Optional import destination for verified first-time download/installer reports.
-- No synthetic reports and no per-device download tracking.
create table if not exists public.auto_admin_store_download_reports (
  platform text not null check (platform in ('ios','android')),
  report_date date not null,
  download_count bigint not null check (download_count >= 0),
  source text not null,
  imported_at timestamptz not null default now(),
  primary key (platform, report_date)
);
alter table public.auto_admin_store_download_reports enable row level security;
revoke all on public.auto_admin_store_download_reports from anon, authenticated;
grant select, insert, update, delete on public.auto_admin_store_download_reports to service_role;

-- Only synchronizes a verified staff user's own actual Auth email.
-- A requested but unconfirmed email change cannot overwrite the admin directory.
create or replace function public.sync_my_admin_email()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare verified_email text;
begin
  if not exists (select 1 from public.admin_profiles where user_id = auth.uid() and is_active = true) then return null; end if;
  select email into verified_email from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if verified_email is null then return null; end if;
  update public.admin_profiles set email = verified_email
    where user_id = auth.uid() and is_active = true and email is distinct from verified_email;
  return verified_email;
end;
$$;
revoke all on function public.sync_my_admin_email() from public, anon;
grant execute on function public.sync_my_admin_email() to authenticated;

commit;
