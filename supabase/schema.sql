-- Aurelio database: anyone can sign in with Google and keep their own private data. Leo and
-- Soniya are the two members: they also share a small layer with each other (activity, today's
-- numbers, nudges) that nobody else can see.
-- Run once in the Supabase SQL editor (Dashboard → SQL → New query). Safe to re-run.
--
-- The deploy workflow (.github/workflows/pages.yml) runs this, then push.sql, and fills `members`
-- from the LEO_EMAIL and SONIYA_EMAIL repository secrets so the addresses never live in the code.

-- ─── Who may use the app ─────────────────────────────────────────────────────

create table if not exists public.members (
  email text primary key,
  role  text not null unique check (role in ('leo', 'sonia'))
);

-- True when the signed-in user is one of the two members. The shared layer checks it.
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members m where lower(m.email) = lower(auth.jwt() ->> 'email'));
$$;

-- The two members' account ids, so the shared layer can never reach anyone else's rows.
create or replace function public.member_ids() returns setof uuid
language sql stable security definer set search_path = public, auth as $$
  select u.id from auth.users u join public.members m on lower(m.email) = lower(u.email);
$$;
revoke all on function public.member_ids() from public, anon;
grant execute on function public.member_ids() to authenticated;

-- ─── Tables ──────────────────────────────────────────────────────────────────

create table if not exists public.profiles (
  id         uuid primary key references auth.users on delete cascade,
  email      text not null,
  name       text not null,
  role       text not null unique check (role in ('leo', 'sonia'))
);

create table if not exists public.routines (
  id               text primary key,
  user_id          uuid not null references auth.users on delete cascade,
  name             text not null,
  description      text,
  icon             text not null,
  time_category    text not null check (time_category in ('morning', 'afternoon', 'evening', 'night', 'custom')),
  category_label   text,
  scheduled_time   text check (scheduled_time ~ '^\d{2}:\d{2}$'),
  repeat_pattern   jsonb not null,
  schedule_history jsonb,
  steps            jsonb not null default '[]',
  reminder         jsonb not null,
  active           boolean not null default true,
  inactive_ranges  jsonb,
  created_at       date not null,
  updated_at       timestamptz not null default now()
);

-- One row per routine per day: which steps were done. Streaks are calculated from these.
create table if not exists public.routine_completions (
  id                 text primary key,
  routine_id         text not null references public.routines on delete cascade,
  user_id            uuid not null references auth.users on delete cascade,
  date               date not null,
  completed_step_ids jsonb not null default '[]',
  required_step_ids  jsonb,
  skipped_step_ids   jsonb,
  skipped            boolean,
  backfilled         boolean,
  started_at         timestamptz,
  completed_at       timestamptz,
  updated_at         timestamptz not null default now(),
  unique (routine_id, date)
);

create table if not exists public.tasks (
  id           text primary key,
  user_id      uuid not null references auth.users on delete cascade,
  title        text not null,
  notes        text,
  date         date,
  start_time   text check (start_time ~ '^\d{2}:\d{2}$'),
  end_time     text check (end_time ~ '^\d{2}:\d{2}$'),
  priority     text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  deadline     boolean,
  completed    boolean not null default false,
  completed_at timestamptz,
  reminder_at  text, -- local wall-clock time, "2026-10-12T08:45"
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Reminders that fired and nudges between the two. user_id is the person who receives it.
create table if not exists public.notifications (
  id            text primary key,
  user_id       uuid not null references auth.users on delete cascade,
  kind          text not null check (kind in ('routine', 'task', 'deadline', 'catchup', 'partner', 'nudge')),
  title         text not null,
  body          text,
  ref_type      text,
  ref_id        text,
  scheduled_for timestamptz not null,
  status        text not null check (status in ('scheduled', 'sent', 'read')),
  from_user_id  uuid references auth.users on delete set null,
  created_at    timestamptz not null default now()
);

create table if not exists public.activity (
  id         text primary key,
  user_id    uuid not null references auth.users on delete cascade,
  kind       text not null,
  text       text not null,
  value      integer,
  cheered_by uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  id          uuid primary key references auth.users on delete cascade,
  user_id     uuid not null unique references auth.users on delete cascade,
  notif       jsonb not null,
  ori_confirm boolean not null default true,
  updated_at  timestamptz not null default now(),
  check (id = user_id)
);

-- Today's numbers only, so each person can see the other's progress without the details.
create table if not exists public.daily_status (
  id         text primary key,
  user_id    uuid not null references auth.users on delete cascade,
  date       date not null,
  done       integer not null,
  total      integer not null,
  unit       text not null check (unit in ('routines', 'tasks')),
  streak     integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

-- Goals for an ISO week ("2026-W42"). Private to the owner.
create table if not exists public.weekly_goals (
  id         text primary key,
  user_id    uuid not null references auth.users on delete cascade,
  week       text not null check (week ~ '^\d{4}-W\d{2}$'),
  title      text not null,
  done       boolean not null default false,
  done_at    timestamptz,
  position   integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Added later; safe to re-run on a database that already has data.
-- Everyone who signs in has a profile now, so a role (which layout: 'leo' is the tracker, 'sonia'
-- the planner) is no longer one per person.
alter table public.profiles drop constraint if exists profiles_role_key;
alter table public.weekly_goals add column if not exists steps jsonb not null default '[]';
alter table public.weekly_goals add column if not exists routine_id text references public.routines on delete set null;
alter table public.weekly_goals add column if not exists priority boolean not null default false;

-- Leo's weekly tracker: the same list every day of a week, ticked day by day. Private to the owner.
create table if not exists public.track_items (
  id         text primary key,
  user_id    uuid not null references auth.users on delete cascade,
  title      text not null,
  slot       text not null default 'day' check (slot in ('morning', 'day', 'evening')),
  position   integer not null default 0,
  start_week text not null check (start_week ~ '^\d{4}-W\d{2}$'),
  end_week   text check (end_week ~ '^\d{4}-W\d{2}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.track_checks (
  id         text primary key,
  user_id    uuid not null references auth.users on delete cascade,
  item_id    text not null references public.track_items on delete cascade,
  date       date not null,
  created_at timestamptz not null default now()
);
-- Sub to-dos sit under another item on the list.
alter table public.track_items add column if not exists parent_id text references public.track_items on delete cascade;
-- Notes, often read from a photo of a notepad. `image` is a small JPEG data URL.
create table if not exists public.notes (
  id         text primary key,
  user_id    uuid not null references auth.users on delete cascade,
  title      text not null default '',
  body       text not null default '',
  image      text,
  pinned     boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Several photos to a note, and where it was made.
alter table public.notes add column if not exists images jsonb not null default '[]';
alter table public.notes add column if not exists place text;
alter table public.notes add column if not exists lat double precision;
alter table public.notes add column if not exists lng double precision;
-- One journal entry a day, with the question it answered.
create table if not exists public.journal_entries (
  id         text primary key,
  user_id    uuid not null references auth.users on delete cascade,
  date       date not null,
  prompt     text not null,
  body       text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists routines_user on public.routines (user_id);
create index if not exists completions_user_date on public.routine_completions (user_id, date);
create index if not exists tasks_user_date on public.tasks (user_id, date);
create index if not exists notifications_user on public.notifications (user_id, scheduled_for desc);
create index if not exists activity_user on public.activity (user_id, created_at desc);
create index if not exists goals_user_week on public.weekly_goals (user_id, week);
create index if not exists track_items_user on public.track_items (user_id);
create index if not exists track_checks_user on public.track_checks (user_id, date);
create index if not exists notes_user on public.notes (user_id);
create index if not exists journal_user on public.journal_entries (user_id, date);

-- ─── Row Level Security ──────────────────────────────────────────────────────

alter table public.members             enable row level security;
alter table public.profiles            enable row level security;
alter table public.routines            enable row level security;
alter table public.routine_completions enable row level security;
alter table public.tasks               enable row level security;
alter table public.notifications       enable row level security;
alter table public.activity            enable row level security;
alter table public.settings            enable row level security;
alter table public.daily_status        enable row level security;
alter table public.weekly_goals        enable row level security;
alter table public.track_items         enable row level security;
alter table public.track_checks        enable row level security;
alter table public.notes               enable row level security;
alter table public.journal_entries     enable row level security;

-- Private tables: only the owner, whoever they are.
do $$
declare t text;
begin
  foreach t in array array['routines', 'routine_completions', 'tasks', 'settings', 'weekly_goals', 'track_items', 'track_checks', 'notes', 'journal_entries'] loop
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format('create policy own_rows on public.%I for all to authenticated
      using (user_id = auth.uid())
      with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Profiles: you read your own; the two members also read each other's (names and roles only).
-- A member's role comes from the allowlist; everyone else gets the tracker ('leo' layout).
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or (public.is_member() and id in (select public.member_ids())));
drop policy if exists profiles_write on public.profiles;
create policy profiles_write on public.profiles for all to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and role = coalesce(
    (select m.role from public.members m where lower(m.email) = lower(auth.jwt() ->> 'email')), 'leo'));

-- Shared between the two members only, read-only for the other one: activity and today's numbers.
drop policy if exists activity_read on public.activity;
create policy activity_read on public.activity for select to authenticated
  using (user_id = auth.uid() or (public.is_member() and user_id in (select public.member_ids())));
drop policy if exists activity_write on public.activity;
create policy activity_write on public.activity for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists status_read on public.daily_status;
create policy status_read on public.daily_status for select to authenticated
  using (user_id = auth.uid() or (public.is_member() and user_id in (select public.member_ids())));
drop policy if exists status_write on public.daily_status;
create policy status_write on public.daily_status for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Notifications: you read and update your own; a member may also send a nudge or encouragement to the other member.
drop policy if exists notifications_own on public.notifications;
create policy notifications_own on public.notifications for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists notifications_send on public.notifications;
create policy notifications_send on public.notifications for insert to authenticated
  with check (public.is_member() and from_user_id = auth.uid() and kind in ('partner', 'nudge')
    and user_id in (select public.member_ids()));

-- The allowlist itself is never readable from the app.
