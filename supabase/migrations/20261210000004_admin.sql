-- M4: admin dashboard.
-- All admin_* functions are executable by the service role ONLY. The app checks that the
-- signed-in user is an admin before calling them. They return aggregates and account
-- metadata, never message content or dates of birth.

create index if not exists profiles_created_at on public.profiles (created_at desc);
create index if not exists profiles_last_seen_at on public.profiles (last_seen_at desc);
create index if not exists match_sessions_started_at on public.match_sessions (started_at desc);
create index if not exists messages_created_at on public.messages (created_at desc);

-- ─────────────────────────────────────────────── overview numbers
create or replace function public.admin_overview(p_tz text default 'UTC') returns jsonb
language sql stable security definer set search_path = public as $$
  with
  bounds as (
    select date_trunc('day', now() at time zone p_tz) at time zone p_tz as today,
           now() - interval '7 days' as d7, now() - interval '30 days' as d30, now() - interval '24 hours' as h24
  ),
  days as (
    select (generate_series(
      date_trunc('day', now() at time zone p_tz) - interval '29 days',
      date_trunc('day', now() at time zone p_tz), interval '1 day'))::date as d
  ),
  sess7 as (select * from match_sessions, bounds where started_at >= bounds.d7)
  select jsonb_build_object(
    'users', (select jsonb_build_object(
      'total', count(*),
      'new_today', count(*) filter (where created_at >= (select today from bounds)),
      'new_7d', count(*) filter (where created_at >= (select d7 from bounds)),
      'new_30d', count(*) filter (where created_at >= (select d30 from bounds)),
      'active_24h', count(*) filter (where last_seen_at >= (select h24 from bounds)),
      'active_7d', count(*) filter (where last_seen_at >= (select d7 from bounds)),
      'suspended', count(*) filter (where status = 'suspended'),
      'banned', count(*) filter (where status = 'banned')
    ) from profiles),
    'chats', (select jsonb_build_object(
      'total', (select count(*) from match_sessions),
      'today', (select count(*) from match_sessions where started_at >= (select today from bounds)),
      'd7', count(*),
      'kept_7d', count(*) filter (where end_reason = 'kept'),
      'avg_seconds_7d', coalesce(round(avg(extract(epoch from ended_at - started_at)) filter (where ended_at is not null)), 0),
      'by_mode_7d', jsonb_build_object(
        'friends', count(*) filter (where mode = 'friends'),
        'dating', count(*) filter (where mode = 'dating'),
        'talk', count(*) filter (where mode = 'talk')),
      'end_reasons_7d', jsonb_build_object(
        'skipped', count(*) filter (where end_reason = 'skipped'),
        'left', count(*) filter (where end_reason = 'left'),
        'disconnected', count(*) filter (where end_reason = 'disconnected'),
        'kept', count(*) filter (where end_reason = 'kept'))
    ) from sess7),
    'connections', (select jsonb_build_object(
      'kept', count(*) filter (where status = 'kept'),
      'removed', count(*) filter (where status = 'removed')
    ) from connections),
    'dms', (select jsonb_build_object(
      'today', count(*) filter (where created_at >= (select today from bounds)),
      'd7', count(*) filter (where created_at >= (select d7 from bounds)),
      'active_threads_7d', count(distinct thread_id) filter (where created_at >= (select d7 from bounds))
    ) from messages where sender_id is not null and not from_random_chat),
    'series', (select jsonb_agg(jsonb_build_object(
        'day', d,
        'signups', (select count(*) from profiles p where (p.created_at at time zone p_tz)::date = d),
        'chats', (select count(*) from match_sessions s where (s.started_at at time zone p_tz)::date = d),
        'kept', (select count(*) from match_sessions s where (s.started_at at time zone p_tz)::date = d and s.end_reason = 'kept'),
        'dms', (select count(*) from messages m where (m.created_at at time zone p_tz)::date = d and m.sender_id is not null and not m.from_random_chat)
      ) order by d) from days),
    'countries', (select coalesce(jsonb_agg(jsonb_build_object('key', country, 'n', n) order by n desc), '[]')
      from (select country, count(*) n from profiles where country is not null group by country order by n desc limit 12) x),
    'languages', (select coalesce(jsonb_agg(jsonb_build_object('key', l, 'n', n) order by n desc), '[]')
      from (select l, count(*) n from profiles, unnest(languages) l group by l order by n desc limit 12) x),
    'interests', (select coalesce(jsonb_agg(jsonb_build_object('key', i, 'n', n) order by n desc), '[]')
      from (select i, count(*) n from profiles, unnest(interests) i group by i order by n desc limit 12) x),
    'modes', (select jsonb_build_object(
      'friends', count(*) filter (where last_mode = 'friends'),
      'dating', count(*) filter (where last_mode = 'dating'),
      'talk', count(*) filter (where last_mode = 'talk')) from profiles),
    -- age is only ever shown as these buckets
    'ages', (select jsonb_build_object(
      '18-24', count(*) filter (where a between 18 and 24),
      '25-34', count(*) filter (where a between 25 and 34),
      '35-44', count(*) filter (where a between 35 and 44),
      '45+', count(*) filter (where a >= 45))
      from (select age_years(dob) a from profile_private) x),
    'genders', (select jsonb_build_object(
      'woman', count(*) filter (where gender = 'woman'),
      'man', count(*) filter (where gender = 'man'),
      'nonbinary', count(*) filter (where gender = 'nonbinary'),
      'other', count(*) filter (where gender = 'other'),
      'unspecified', count(*) filter (where gender = 'unspecified')) from profile_private),
    'profile_completion', (select jsonb_build_object(
      'with_interests', count(*) filter (where cardinality(interests) > 0),
      'with_languages', count(*) filter (where cardinality(languages) > 0),
      'with_country', count(*) filter (where country is not null),
      'with_bio', count(*) filter (where bio <> '')) from profiles)
  )
$$;

-- ─────────────────────────────────────────────── users list
create or replace function public.admin_users(
  p_q text default '', p_status text default 'all', p_limit int default 50, p_offset int default 0
) returns table (
  id uuid, username text, avatar_emoji text, avatar_color text, country char(2), status public.account_status,
  role public.user_role, created_at timestamptz, last_seen_at timestamptz, last_mode public.chat_mode,
  interests text[], languages text[], chats bigint, connections bigint, dms_sent bigint, total bigint
)
language sql stable security definer set search_path = public as $$
  with f as (
    select p.* from profiles p
    where (coalesce(p_q, '') = '' or p.username like replace(replace(replace(lower(p_q), '\', '\\'), '%', '\%'), '_', '\_') || '%')
      and (p_status = 'all' or p.status::text = p_status or (p_status = 'admin' and p.role = 'admin'))
  )
  select f.id, f.username, f.avatar_emoji, f.avatar_color, f.country, f.status, f.role, f.created_at, f.last_seen_at,
         f.last_mode, f.interests, f.languages,
         (select count(*) from match_sessions s where s.user_a = f.id or s.user_b = f.id),
         (select count(*) from connections c where c.status = 'kept' and (c.user_low = f.id or c.user_high = f.id)),
         (select count(*) from messages m where m.sender_id = f.id and not m.from_random_chat),
         count(*) over ()
  from f
  order by f.created_at desc
  limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
$$;

-- ─────────────────────────────────────────────── account status (logged)
create or replace function public.admin_set_status(
  p_actor uuid, p_user uuid, p_status public.account_status, p_note text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare v_old public.account_status;
begin
  if not exists (select 1 from profiles where id = p_actor and role = 'admin') then raise exception 'NOT_ADMIN'; end if;
  if p_actor = p_user then raise exception 'CANNOT_CHANGE_SELF'; end if;
  select status into v_old from profiles where id = p_user for update;
  if v_old is null then raise exception 'NO_USER'; end if;
  update profiles set status = p_status where id = p_user;
  insert into moderation_events (user_id, source, category, severity, action, detail)
  values (p_user, 'admin', 'account_status', 3,
          case p_status when 'active' then 'unban' when 'suspended' then 'suspend' else 'ban' end,
          jsonb_build_object('by', p_actor, 'from', v_old, 'to', p_status, 'note', left(p_note, 500)));
end $$;

create or replace function public.admin_recent_actions(p_limit int default 30)
returns table (at timestamptz, action text, username text, by_username text, note text)
language sql stable security definer set search_path = public as $$
  select e.created_at, e.action, p.username, a.username, e.detail->>'note'
  from moderation_events e
  left join profiles p on p.id = e.user_id
  left join profiles a on a.id = (e.detail->>'by')::uuid
  where e.source = 'admin'
  order by e.created_at desc
  limit least(greatest(p_limit, 1), 100)
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'admin_overview(text)', 'admin_users(text, text, int, int)',
    'admin_set_status(uuid, uuid, public.account_status, text)', 'admin_recent_actions(int)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
