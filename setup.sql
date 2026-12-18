-- ============================================================
-- Recommendations table for the portfolio
-- Run once in Supabase: Dashboard → SQL Editor → New query → Run
-- ============================================================

create table if not exists public.recommendations (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  role         text,
  linkedin_url text,
  message      text not null,
  approved     boolean not null default false,
  created_at   timestamptz not null default now(),

  constraint recommendations_name_len
    check (char_length(btrim(name)) between 2 and 80),
  constraint recommendations_role_len
    check (role is null or char_length(role) <= 100),
  constraint recommendations_linkedin_len
    check (linkedin_url is null or char_length(linkedin_url) <= 200),
  constraint recommendations_linkedin_format
    check (linkedin_url is null or linkedin_url ~* '^https://([a-z0-9-]+\.)?linkedin\.com/'),
  constraint recommendations_message_len
    check (char_length(btrim(message)) between 20 and 600)
);

-- Speeds up "approved rows, newest first"
create index if not exists recommendations_approved_created_idx
  on public.recommendations (approved, created_at desc);

-- ------------------------------------------------------------
-- Row Level Security
-- ------------------------------------------------------------
alter table public.recommendations enable row level security;

-- Start from zero privileges for the public roles, then grant only what is needed.
revoke all on public.recommendations from anon, authenticated;

-- Visitors may insert only these columns (they cannot set id, approved or created_at)...
grant insert (name, role, linkedin_url, message) on public.recommendations to anon, authenticated;
-- ...and read rows (RLS below limits this to approved rows).
grant select on public.recommendations to anon, authenticated;
-- No UPDATE or DELETE is granted, and no policy allows them.

drop policy if exists "Public can submit unapproved recommendations" on public.recommendations;
create policy "Public can submit unapproved recommendations"
  on public.recommendations
  for insert
  to anon, authenticated
  with check (approved = false);

drop policy if exists "Public can read approved recommendations" on public.recommendations;
create policy "Public can read approved recommendations"
  on public.recommendations
  for select
  to anon, authenticated
  using (approved = true);

-- ============================================================
-- To approve a recommendation:
--   Table Editor → recommendations → tick the "approved" cell → Save.
-- Or in SQL:
--   update public.recommendations set approved = true where id = '<id>';
-- To remove spam: select the row in Table Editor → Delete.
-- (The dashboard uses an admin role, so RLS does not block you there.)
-- ============================================================
