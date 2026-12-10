-- FoundYou — initial schema
-- Principles:
--  * Random-chat message CONTENT never lands in Postgres unless both users Keep.
--  * Every table has RLS enabled. Writes that need cross-user effects
--    (matching, keeping, moderation) happen server-side with the service role.
--  * Private data (DOB, dating prefs) lives in profile_private, readable only by its owner.

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────── enums
create type public.chat_mode as enum ('friends', 'dating', 'talk');
create type public.user_role as enum ('user', 'admin');
create type public.account_status as enum ('active', 'suspended', 'banned');
create type public.gender as enum ('woman', 'man', 'nonbinary', 'other', 'unspecified');
create type public.connection_status as enum ('kept', 'removed');
create type public.message_kind as enum ('text', 'image', 'voice', 'system');
create type public.report_status as enum ('open', 'actioned', 'dismissed');
create type public.session_end_reason as enum ('skipped', 'left', 'disconnected', 'moderation', 'expired', 'kept');

-- ─────────────────────────────────────────────────────────────── profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  avatar_emoji text not null default '🙂',
  avatar_color text not null default 'sunshine'
    check (avatar_color in ('sunshine', 'rose', 'sky', 'mint', 'coral', 'tangerine')),
  bio text not null default '' check (char_length(bio) <= 160),
  country char(2) check (country ~ '^[A-Z]{2}$'),
  interests text[] not null default '{}' check (cardinality(interests) <= 8),
  languages text[] not null default '{}' check (cardinality(languages) <= 5),
  hide_online boolean not null default false,
  last_mode public.chat_mode not null default 'friends',
  role public.user_role not null default 'user',
  status public.account_status not null default 'active',
  username_changed_at timestamptz,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint username_format check (username ~ '^[a-z0-9_]{3,20}$')
);
create unique index profiles_username_key on public.profiles (username);

-- Private, owner-only data. DOB is set once at sign-up and can't be edited by the user.
create table public.profile_private (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  dob date not null,
  gender public.gender not null default 'unspecified',
  seeking public.gender[] not null default '{}',
  age_min smallint not null default 18 check (age_min >= 18),
  age_max smallint not null default 99 check (age_max <= 99),
  updated_at timestamptz not null default now(),
  constraint age_range check (age_min <= age_max)
);

create or replace function public.age_years(d date) returns int
language sql stable as $$ select extract(year from age(current_date, d))::int $$;

-- Enforce 18+ on insert (CHECK constraints can't use current_date reliably).
create or replace function public.tg_enforce_adult() returns trigger
language plpgsql as $$
begin
  if new.dob > current_date or public.age_years(new.dob) < 18 then
    raise exception 'UNDERAGE' using errcode = 'check_violation';
  end if;
  if new.dob < date '1900-01-01' then
    raise exception 'DOB_INVALID' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger enforce_adult before insert or update of dob on public.profile_private
  for each row execute function public.tg_enforce_adult();

-- 30-day username change cooldown + updated_at.
create or replace function public.tg_profiles_before_update() returns trigger
language plpgsql as $$
begin
  if new.username is distinct from old.username then
    if old.username_changed_at is not null
       and old.username_changed_at > now() - interval '30 days' then
      raise exception 'USERNAME_COOLDOWN' using errcode = 'check_violation';
    end if;
    new.username_changed_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_before_update before update on public.profiles
  for each row execute function public.tg_profiles_before_update();

create table public.reserved_usernames (username text primary key);
insert into public.reserved_usernames (username) values
  ('admin'), ('administrator'), ('foundyou'), ('support'), ('help'), ('mod'),
  ('moderator'), ('system'), ('root'), ('staff'), ('official'), ('security'),
  ('null'), ('undefined'), ('api'), ('me'), ('you');

create or replace function public.tg_username_not_reserved() returns trigger
language plpgsql as $$
begin
  if exists (select 1 from public.reserved_usernames r where r.username = new.username) then
    raise exception 'USERNAME_RESERVED' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger username_not_reserved before insert or update of username on public.profiles
  for each row execute function public.tg_username_not_reserved();

-- ─────────────────────────────────────────────────────────────── matching
-- Metadata only. Message text for random chats lives in Redis (TTL).
create table public.match_sessions (
  id uuid primary key default gen_random_uuid(),
  mode public.chat_mode not null,
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  ended_by uuid references public.profiles (id) on delete set null,
  end_reason public.session_end_reason,
  constraint distinct_users check (user_a <> user_b)
);
create index match_sessions_user_a on public.match_sessions (user_a, started_at desc);
create index match_sessions_user_b on public.match_sessions (user_b, started_at desc);

create table public.keep_requests (
  session_id uuid not null references public.match_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes',
  primary key (session_id, user_id)
);

-- ─────────────────────────────────────────────────────────────── connections & DMs
create table public.connections (
  id uuid primary key default gen_random_uuid(),
  user_low uuid not null references public.profiles (id) on delete cascade,
  user_high uuid not null references public.profiles (id) on delete cascade,
  status public.connection_status not null default 'kept',
  origin_session_id uuid references public.match_sessions (id) on delete set null,
  origin_mode public.chat_mode,
  created_at timestamptz not null default now(),
  constraint ordered_pair check (user_low < user_high),
  constraint unique_pair unique (user_low, user_high)
);

create table public.threads (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null unique references public.connections (id) on delete cascade,
  last_message_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.thread_members (
  thread_id uuid not null references public.threads (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  pinned boolean not null default false,
  archived boolean not null default false,
  muted boolean not null default false,
  last_read_at timestamptz,
  primary key (thread_id, user_id)
);
create index thread_members_user on public.thread_members (user_id);

create table public.media (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('image', 'voice', 'avatar')),
  storage_path text not null,
  bytes int,
  duration_ms int,
  moderation_status text not null default 'pending'
    check (moderation_status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  kind public.message_kind not null default 'text',
  body text check (char_length(body) <= 2000),
  reply_to_id uuid references public.messages (id) on delete set null,
  media_id uuid references public.media (id) on delete set null,
  -- true for messages copied from the random chat at Keep time
  from_random_chat boolean not null default false,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz
);
create index messages_thread_created on public.messages (thread_id, created_at desc);

create table public.message_reactions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null check (char_length(emoji) <= 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

-- ─────────────────────────────────────────────────────────────── safety
create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint no_self_block check (blocker_id <> blocked_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  reported_id uuid not null references public.profiles (id) on delete cascade,
  session_id uuid references public.match_sessions (id) on delete set null,
  thread_id uuid references public.threads (id) on delete set null,
  reason text not null check (reason in
    ('harassment', 'sexual', 'scam', 'hate', 'underage', 'spam', 'self_harm', 'other')),
  details text check (char_length(details) <= 1000),
  snapshot jsonb, -- last N messages at report time (server-captured)
  status public.report_status not null default 'open',
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index reports_status on public.reports (status, created_at desc);

create table public.moderation_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete cascade,
  session_id uuid references public.match_sessions (id) on delete set null,
  thread_id uuid references public.threads (id) on delete set null,
  source text not null check (source in ('rules', 'ai', 'report', 'admin')),
  category text not null,
  severity smallint not null check (severity between 1 and 5),
  action text not null check (action in ('none', 'warn', 'end_chat', 'suspend', 'ban', 'unban')),
  detail jsonb,
  created_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────── misc
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table public.feature_flags (
  key text primary key,
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.feature_flags (key, enabled) values
  ('translate', false), ('donations', false), ('voice_notes', false),
  ('dm_images', false), ('dark_mode', false), ('rooms', false), ('streaks', false);

-- V2 tables (schema now, features later)
create table public.streaks (
  connection_id uuid primary key references public.connections (id) on delete cascade,
  current_days int not null default 0,
  best_days int not null default 0,
  last_active_date date
);

create table public.verifications (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  media_id uuid references public.media (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  kind text not null check (kind in ('vent', 'debate', 'language_exchange', 'topic')),
  title text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.room_members (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

-- ─────────────────────────────────────────────────────────────── helper functions
-- SECURITY DEFINER so policies can consult other tables without recursive RLS.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin')
$$;

create or replace function public.is_thread_member(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from thread_members tm
    join threads th on th.id = tm.thread_id
    join connections c on c.id = th.connection_id
    where tm.thread_id = t and tm.user_id = auth.uid() and c.status = 'kept'
  )
$$;

create or replace function public.is_connected_with(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from connections c
    where c.status = 'kept'
      and c.user_low = least(auth.uid(), other)
      and c.user_high = greatest(auth.uid(), other)
  )
$$;

create or replace function public.in_active_session_with(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from match_sessions s
    where (s.user_a = auth.uid() and s.user_b = other
        or s.user_b = auth.uid() and s.user_a = other)
      -- active, or ended within the 10-minute Keep window
      and (s.ended_at is null or s.ended_at > now() - interval '10 minutes')
  )
$$;

create or replace function public.is_blocked_between(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from blocks b
    where (b.blocker_id = auth.uid() and b.blocked_id = other)
       or (b.blocker_id = other and b.blocked_id = auth.uid())
  )
$$;

-- Search: ONLY the caller's own kept connections.
create or replace function public.search_connections(q text)
returns table (user_id uuid, username text, avatar_emoji text, avatar_color text, thread_id uuid)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.avatar_emoji, p.avatar_color, th.id
  from connections c
  join threads th on th.connection_id = c.id
  join profiles p on p.id = case when c.user_low = auth.uid() then c.user_high else c.user_low end
  where c.status = 'kept'
    and auth.uid() in (c.user_low, c.user_high)
    -- escape LIKE metacharacters so the query is a literal prefix
    and p.username like replace(replace(replace(lower(coalesce(q, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  order by p.username
  limit 25
$$;

-- ─────────────────────────────────────────────────────────────── RLS
alter table public.profiles enable row level security;
alter table public.profile_private enable row level security;
alter table public.reserved_usernames enable row level security;
alter table public.match_sessions enable row level security;
alter table public.keep_requests enable row level security;
alter table public.connections enable row level security;
alter table public.threads enable row level security;
alter table public.thread_members enable row level security;
alter table public.media enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.moderation_events enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.feature_flags enable row level security;
alter table public.streaks enable row level security;
alter table public.verifications enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;

-- profiles: visible to self, kept connections, current/just-ended match partner, admins.
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid()
  or public.is_connected_with(id)
  or public.in_active_session_with(id)
  or public.is_admin()
);
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
-- Column-level: users may NOT change role/status/id/timestamps themselves.
revoke update on public.profiles from authenticated;
grant update (username, avatar_emoji, avatar_color, bio, country, interests, languages,
  hide_online, last_mode) on public.profiles to authenticated;
-- Inserts happen server-side (service role) at sign-up/onboarding.

create policy profile_private_select_own on public.profile_private for select to authenticated
  using (user_id = auth.uid());
create policy profile_private_update_own on public.profile_private for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.profile_private from authenticated;
grant update (gender, seeking, age_min, age_max) on public.profile_private to authenticated;

create policy match_sessions_select on public.match_sessions for select to authenticated
  using (auth.uid() in (user_a, user_b) or public.is_admin());

create policy keep_requests_select on public.keep_requests for select to authenticated using (
  exists (select 1 from public.match_sessions s
          where s.id = session_id and auth.uid() in (s.user_a, s.user_b))
);

create policy connections_select on public.connections for select to authenticated
  using (status = 'kept' and auth.uid() in (user_low, user_high));

create policy threads_select on public.threads for select to authenticated
  using (public.is_thread_member(id));

create policy thread_members_select on public.thread_members for select to authenticated
  using (public.is_thread_member(thread_id));
create policy thread_members_update_own on public.thread_members for update to authenticated
  using (user_id = auth.uid() and public.is_thread_member(thread_id))
  with check (user_id = auth.uid());
revoke update on public.thread_members from authenticated;
grant update (pinned, archived, muted, last_read_at) on public.thread_members to authenticated;

create policy messages_select on public.messages for select to authenticated
  using (public.is_thread_member(thread_id));
create policy messages_insert on public.messages for insert to authenticated with check (
  sender_id = auth.uid()
  and kind = 'text'
  and from_random_chat = false
  and public.is_thread_member(thread_id)
  and not exists (
    select 1 from public.thread_members other
    where other.thread_id = messages.thread_id and other.user_id <> auth.uid()
      and public.is_blocked_between(other.user_id)
  )
);
create policy messages_soft_delete_own on public.messages for update to authenticated
  using (sender_id = auth.uid() and public.is_thread_member(thread_id))
  with check (sender_id = auth.uid());
revoke update on public.messages from authenticated;
grant update (deleted_at, edited_at, body) on public.messages to authenticated;

create policy reactions_select on public.message_reactions for select to authenticated using (
  exists (select 1 from public.messages m where m.id = message_id and public.is_thread_member(m.thread_id))
);
create policy reactions_insert_own on public.message_reactions for insert to authenticated with check (
  user_id = auth.uid()
  and exists (select 1 from public.messages m where m.id = message_id and public.is_thread_member(m.thread_id))
);
create policy reactions_delete_own on public.message_reactions for delete to authenticated
  using (user_id = auth.uid());

create policy media_select on public.media for select to authenticated
  using (owner_id = auth.uid() or public.is_admin());

create policy blocks_select_own on public.blocks for select to authenticated
  using (blocker_id = auth.uid());
create policy blocks_insert_own on public.blocks for insert to authenticated
  with check (blocker_id = auth.uid());
create policy blocks_delete_own on public.blocks for delete to authenticated
  using (blocker_id = auth.uid());

-- Reports are created server-side (so the snapshot can't be forged); users can read their own.
create policy reports_select on public.reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_admin());

create policy moderation_events_admin on public.moderation_events for select to authenticated
  using (public.is_admin());

create policy push_own_all on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy flags_read on public.feature_flags for select to anon, authenticated using (true);

create policy streaks_select on public.streaks for select to authenticated using (
  exists (select 1 from public.connections c where c.id = connection_id
          and c.status = 'kept' and auth.uid() in (c.user_low, c.user_high))
);
create policy verifications_select_own on public.verifications for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy rooms_read on public.rooms for select to authenticated using (is_active);
create policy room_members_select on public.room_members for select to authenticated using (
  exists (select 1 from public.room_members me where me.room_id = room_members.room_id and me.user_id = auth.uid())
);

-- Lock down helper functions to signed-in users.
revoke execute on function public.search_connections(text) from public, anon;
grant execute on function public.search_connections(text) to authenticated;
