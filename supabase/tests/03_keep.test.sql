-- Mutual Keep + DMs. Run with: pnpm test:db
\set ON_ERROR_STOP 1
set client_min_messages = warning;
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), false);
  if u is null then execute 'set role anon'; else execute 'set role authenticated'; end if;
end $$;
create or replace function pg_temp.as_service() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', false); end $$;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'FAIL: %', label; end if;
  raise notice 'ok - %', label;
end $$;
create or replace function pg_temp.fails(stmt text, label text) returns void language plpgsql as $$
begin
  begin execute stmt; exception when others then raise notice 'ok - % (%)', label, sqlerrm; return; end;
  raise exception 'FAIL (expected error): %', label;
end $$;
set client_min_messages = notice;
\o /dev/null

select pg_temp.as_service();
insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b2'), ('00000000-0000-0000-0000-0000000000c3');
insert into profiles (id, username) values
  ('00000000-0000-0000-0000-0000000000a1', 'ada'),
  ('00000000-0000-0000-0000-0000000000b2', 'bayo'),
  ('00000000-0000-0000-0000-0000000000c3', 'chidi');
insert into match_sessions (id, mode, user_a, user_b) values
  ('99999999-0000-0000-0000-000000000001', 'friends', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2');

-- The ephemeral chat as it comes out of Redis
create temp table chat as select $j$[
  {"id":"aaaaaaaa-0000-0000-0000-000000000001","senderId":"00000000-0000-0000-0000-0000000000a1","kind":"text","body":"hey bayo","at":1796900000000,
   "reactions":{"00000000-0000-0000-0000-0000000000b2":"🔥","00000000-0000-0000-0000-0000000000c3":"💀"}},
  {"id":"aaaaaaaa-0000-0000-0000-000000000002","senderId":"00000000-0000-0000-0000-0000000000b2","kind":"icebreaker","key":3,"at":1796900001000},
  {"id":"aaaaaaaa-0000-0000-0000-000000000003","senderId":"00000000-0000-0000-0000-0000000000b2","kind":"text","body":"hello!","replyTo":"aaaaaaaa-0000-0000-0000-000000000001","at":1796900002000},
  {"id":"aaaaaaaa-0000-0000-0000-000000000004","senderId":"00000000-0000-0000-0000-0000000000c3","kind":"text","body":"injected","at":1796900003000}
]$j$::jsonb as j;
grant select on chat to authenticated;

-- clients can never call keep_session themselves
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.fails($$ select keep_session('99999999-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c3', 'friends', '[]') $$,
  'users cannot create connections by calling keep_session');

select pg_temp.as_service();
create temp table kept as select keep_session('99999999-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'friends', (select j from chat)) as thread_id;
select keep_session('99999999-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'friends', (select j from chat)); -- twice
grant select on kept to authenticated;

select pg_temp.ok((select count(*) from connections where user_low = '00000000-0000-0000-0000-0000000000a1' and user_high = '00000000-0000-0000-0000-0000000000b2') = 1,
  'keeping twice creates one connection');
select pg_temp.ok((select count(*) from messages where thread_id = (select thread_id from kept)) = 4,
  'chat copied once: 2 texts + 1 icebreaker + kept marker (stranger''s message dropped)');
select pg_temp.ok((select body from messages where id = 'aaaaaaaa-0000-0000-0000-000000000002') = 'ib:friends:3',
  'icebreaker stored as a translatable system message');
select pg_temp.ok((select reply_to_id from messages where id = 'aaaaaaaa-0000-0000-0000-000000000003') = 'aaaaaaaa-0000-0000-0000-000000000001',
  'reply link preserved');
select pg_temp.ok((select array_agg(emoji) from message_reactions where message_id = 'aaaaaaaa-0000-0000-0000-000000000001') = array['🔥'],
  'reactions kept, outsiders'' reactions dropped');
select pg_temp.ok((select bool_and(from_random_chat) from messages where thread_id = (select thread_id from kept) and sender_id is not null),
  'messages flagged as from the random chat');
select pg_temp.ok((select end_reason from match_sessions where id = '99999999-0000-0000-0000-000000000001') = 'kept', 'session marked kept');

-- ── ada's view
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.ok((select count(*) from list_threads()) = 1, 'ada sees one chat');
select pg_temp.ok((select username from list_threads()) = 'bayo', 'with bayo');
select pg_temp.ok((select unread from list_threads()) = 0, 'kept history starts as read');
select pg_temp.ok((select count(*) from messages) = 4, 'ada can read the kept history');
select pg_temp.ok((select array_agg(username) from search_connections('ba')) = array['bayo'], 'search finds bayo');

-- ── bayo sends a DM; ada has 1 unread
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
insert into messages (thread_id, sender_id, body) values ((select thread_id from kept), auth.uid(), 'you up?');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.ok((select unread from list_threads()) = 1, 'new DM shows as unread');
select pg_temp.ok((select last_body from list_threads()) = 'you up?', 'list shows the latest message');
update thread_members set last_read_at = now() + interval '1 second' where user_id = auth.uid();
select pg_temp.ok((select unread from list_threads()) = 0, 'reading clears unread');
update thread_members set pinned = true where user_id = auth.uid();
select pg_temp.ok((select pinned from list_threads()), 'ada can pin the chat');

-- ── chidi (stranger)
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c3');
select pg_temp.ok((select count(*) from list_threads()) = 0, 'chidi sees no chats');
select pg_temp.fails($$ select remove_connection((select thread_id from kept)) $$, 'chidi cannot remove their connection');

-- ── ada removes bayo
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.ok(remove_connection((select thread_id from kept)) = '00000000-0000-0000-0000-0000000000b2', 'remove returns the partner');
select pg_temp.ok((select count(*) from list_threads()) = 0, 'removed chat disappears for ada');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
select pg_temp.ok((select count(*) from list_threads()) = 0, 'and for bayo');
select pg_temp.fails($$ insert into messages (thread_id, sender_id, body) values ((select thread_id from kept), auth.uid(), 'hello?') $$,
  'no messaging after removal');

-- ── they meet again and both Keep: connection revived, history intact
select pg_temp.as_service();
select keep_session('99999999-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a1', 'talk', '[]');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.ok((select thread_id from list_threads()) = (select thread_id from kept), 'keeping again revives the same chat');
select pg_temp.ok((select count(*) from messages where body = 'you up?') = 1, 'old history is still there');

select pg_temp.as_service();
\o
\echo 'ALL KEEP TESTS PASSED'
