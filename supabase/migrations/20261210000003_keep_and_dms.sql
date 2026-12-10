-- M3: mutual Keep → permanent DMs.
-- keep_session() is the ONLY way random-chat content reaches Postgres (CLAUDE.md rule 1).

-- ─────────────────────────────────────────────── keep a chat (server / service role only)
-- p_messages: the ephemeral chat as JSON (array of { id, senderId, kind, body?, key?, replyTo?, at, reactions? }).
-- Idempotent: safe to call twice for the same session (e.g. both people tapped Keep at the same instant).
create or replace function public.keep_session(
  p_session uuid, p_a uuid, p_b uuid, p_mode public.chat_mode, p_messages jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_conn uuid;
  v_thread uuid;
begin
  if p_a = p_b then raise exception 'SAME_USER'; end if;

  insert into connections (user_low, user_high, status, origin_session_id, origin_mode)
  values (least(p_a, p_b), greatest(p_a, p_b), 'kept', p_session, p_mode)
  on conflict (user_low, user_high) do update set status = 'kept'   -- revives a removed connection
  returning id into v_conn;

  insert into threads (connection_id) values (v_conn) on conflict (connection_id) do nothing;
  select id into v_thread from threads where connection_id = v_conn;

  insert into thread_members (thread_id, user_id, last_read_at)
  values (v_thread, p_a, now()), (v_thread, p_b, now())
  on conflict (thread_id, user_id) do update set archived = false, last_read_at = now();

  -- Copy the chat. Only the two participants' messages; icebreakers become system messages
  -- ("ib:<mode>:<n>") so each viewer still sees them in their own language.
  insert into messages (id, thread_id, sender_id, kind, body, from_random_chat, created_at)
  select (m->>'id')::uuid, v_thread, (m->>'senderId')::uuid,
         case when m->>'kind' = 'icebreaker' then 'system'::message_kind else 'text'::message_kind end,
         case when m->>'kind' = 'icebreaker' then 'ib:' || p_mode || ':' || (m->>'key')
              else left(m->>'body', 2000) end,
         true,
         to_timestamp((m->>'at')::double precision / 1000)
  from jsonb_array_elements(coalesce(p_messages, '[]'::jsonb)) m
  where (m->>'senderId')::uuid in (p_a, p_b)
    and (m->>'kind' = 'icebreaker' or coalesce(m->>'body', '') <> '')
  on conflict (id) do nothing;

  -- Replies (only to messages that made it into this thread)
  update messages t set reply_to_id = (m->>'replyTo')::uuid
  from jsonb_array_elements(coalesce(p_messages, '[]'::jsonb)) m
  where t.id = (m->>'id')::uuid and t.thread_id = v_thread
    and m->>'replyTo' is not null
    and exists (select 1 from messages r where r.id = (m->>'replyTo')::uuid and r.thread_id = v_thread);

  -- Reactions
  insert into message_reactions (message_id, user_id, emoji)
  select (m->>'id')::uuid, (r.key)::uuid, r.value
  from jsonb_array_elements(coalesce(p_messages, '[]'::jsonb)) m,
       jsonb_each_text(coalesce(m->'reactions', '{}'::jsonb)) r
  where (r.key)::uuid in (p_a, p_b)
    and exists (select 1 from messages x where x.id = (m->>'id')::uuid and x.thread_id = v_thread)
  on conflict do nothing;

  -- "You kept this chat" marker (id = session id, so it's added once)
  insert into messages (id, thread_id, sender_id, kind, body, created_at)
  values (p_session, v_thread, null, 'system', 'kept', now())
  on conflict (id) do nothing;

  update match_sessions set end_reason = 'kept', ended_at = coalesce(ended_at, now()) where id = p_session;
  return v_thread;
end $$;

revoke execute on function public.keep_session(uuid, uuid, uuid, public.chat_mode, jsonb) from public, anon, authenticated;
grant execute on function public.keep_session(uuid, uuid, uuid, public.chat_mode, jsonb) to service_role;

-- ─────────────────────────────────────────────── keep threads.last_message_at fresh
create or replace function public.tg_messages_touch_thread() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update threads set last_message_at = new.created_at
  where id = new.thread_id and (last_message_at is null or last_message_at < new.created_at);
  return new;
end $$;
create trigger messages_touch_thread after insert on public.messages
  for each row execute function public.tg_messages_touch_thread();

-- ─────────────────────────────────────────────── my chats list
create or replace function public.list_threads()
returns table (
  thread_id uuid, partner_id uuid, username text, avatar_emoji text, avatar_color text, country char(2),
  hide_online boolean, last_kind public.message_kind, last_body text, last_sender uuid, last_at timestamptz,
  unread int, pinned boolean, archived boolean, muted boolean, kept_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select th.id, p.id, p.username, p.avatar_emoji, p.avatar_color, p.country, p.hide_online,
         lm.kind, lm.body, lm.sender_id, coalesce(lm.created_at, th.created_at),
         (select count(*) from messages u
           where u.thread_id = th.id and u.deleted_at is null
             and u.sender_id is not null and u.sender_id <> me.user_id
             and u.created_at > coalesce(me.last_read_at, '-infinity'))::int,
         me.pinned, me.archived, me.muted, c.created_at
  from thread_members me
  join threads th on th.id = me.thread_id
  join connections c on c.id = th.connection_id and c.status = 'kept'
  join thread_members other on other.thread_id = th.id and other.user_id <> me.user_id
  join profiles p on p.id = other.user_id
  left join lateral (
    select m.kind, m.body, m.sender_id, m.created_at from messages m
    where m.thread_id = th.id and m.deleted_at is null
    order by m.created_at desc limit 1
  ) lm on true
  where me.user_id = auth.uid()
  order by me.pinned desc, coalesce(lm.created_at, th.created_at) desc
  limit 300
$$;
revoke execute on function public.list_threads() from public, anon;
grant execute on function public.list_threads() to authenticated;

-- ─────────────────────────────────────────────── remove a connection (either person can)
-- Hides the thread for both and stops messaging. Returns the other person's id.
create or replace function public.remove_connection(p_thread uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_partner uuid;
begin
  if not is_thread_member(p_thread) then raise exception 'NOT_MEMBER'; end if;
  update connections set status = 'removed'
  where id = (select connection_id from threads where id = p_thread);
  select user_id into v_partner from thread_members where thread_id = p_thread and user_id <> auth.uid();
  return v_partner;
end $$;
revoke execute on function public.remove_connection(uuid) from public, anon;
grant execute on function public.remove_connection(uuid) to authenticated;
