-- RLS + constraint tests. Run with: pnpm test:db   (needs a Postgres; see README)
-- Each check raises an exception on failure, so ON_ERROR_STOP makes the run fail.
\set ON_ERROR_STOP 1
set client_min_messages = warning;

-- ── helpers ────────────────────────────────────────────────────────────
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), false);
  if u is null then execute 'set role anon'; else execute 'set role authenticated'; end if;
end $$;
create or replace function pg_temp.as_service() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', false);
end $$;
create or replace function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'FAIL: %', label; end if;
  raise notice 'ok - %', label;
end $$;
create or replace function pg_temp.fails(stmt text, label text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    raise notice 'ok - % (%)', label, sqlerrm;
    return;
  end;
  raise exception 'FAIL (expected error): %', label;
end $$;
set client_min_messages = notice;
\o /dev/null

-- ── fixtures (as superuser / service role) ─────────────────────────────
select pg_temp.as_service();
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'),
  ('00000000-0000-0000-0000-00000000000d'),
  ('00000000-0000-0000-0000-00000000000e');
insert into profiles (id, username, role) values
  ('00000000-0000-0000-0000-00000000000a', 'alice', 'user'),
  ('00000000-0000-0000-0000-00000000000b', 'well', 'user'),
  ('00000000-0000-0000-0000-00000000000c', 'carol', 'user'),
  ('00000000-0000-0000-0000-00000000000d', 'dana_admin', 'admin'),
  ('00000000-0000-0000-0000-00000000000e', 'eve', 'user');
insert into profile_private (user_id, dob) values
  ('00000000-0000-0000-0000-00000000000a', '1998-05-01'),
  ('00000000-0000-0000-0000-00000000000b', '1995-01-01'),
  ('00000000-0000-0000-0000-00000000000c', '2000-01-01');

-- alice <-> well: kept connection with a thread and a message
insert into connections (id, user_low, user_high, origin_mode) values
  ('11111111-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b', 'friends');
insert into threads (id, connection_id) values
  ('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001');
insert into thread_members (thread_id, user_id) values
  ('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a'),
  ('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b');
insert into messages (thread_id, sender_id, body) values
  ('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'hey alice');

-- alice <-> eve: random session that ended 20 minutes ago (outside Keep window)
insert into match_sessions (mode, user_a, user_b, started_at, ended_at) values
  ('talk', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000e',
   now() - interval '40 minutes', now() - interval '20 minutes');

-- ── constraints ────────────────────────────────────────────────────────
select pg_temp.fails($$ insert into profile_private (user_id, dob)
  values ('00000000-0000-0000-0000-00000000000d', current_date - interval '17 years') $$,
  'under-18 date of birth is rejected');
select pg_temp.fails($$ insert into profiles (id, username) values (gen_random_uuid(), 'admin') $$,
  'reserved username rejected');
select pg_temp.fails($$ insert into profiles (id, username) values (gen_random_uuid(), 'Bad Name!') $$,
  'invalid username format rejected');
select pg_temp.fails($$ insert into profiles (id, username) values (gen_random_uuid(), 'well') $$,
  'duplicate username rejected');

-- ── anonymous visitor ──────────────────────────────────────────────────
select pg_temp.as_user(null);
select pg_temp.ok((select count(*) from profiles) = 0, 'anon cannot list profiles');
select pg_temp.ok((select count(*) from feature_flags) > 0, 'anon can read feature flags');
select pg_temp.fails($$ select * from search_connections('') $$, 'anon cannot call search');

-- ── alice ──────────────────────────────────────────────────────────────
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.ok((select count(*) from profiles where username = 'alice') = 1, 'alice sees herself');
select pg_temp.ok((select count(*) from profiles where username = 'well') = 1, 'alice sees kept connection well');
select pg_temp.ok((select count(*) from profiles where username = 'carol') = 0, 'alice cannot see stranger carol');
select pg_temp.ok((select count(*) from profiles where username = 'eve') = 0,
  'alice cannot see eve after the Keep window closed');
select pg_temp.ok((select count(*) from profile_private) = 1, 'alice sees only her own private row');
select pg_temp.ok((select count(*) from messages) = 1, 'alice reads her DM thread');
select pg_temp.ok((select array_agg(username) from search_connections('')) = array['well'],
  'search returns only connections');
select pg_temp.ok((select count(*) from search_connections('we')) = 1, 'search by prefix "we" finds well');
select pg_temp.ok((select count(*) from search_connections('car')) = 0, 'search never finds strangers');
select pg_temp.ok((select count(*) from search_connections('%')) = 0, 'search wildcard is escaped');

select pg_temp.fails($$ update profiles set role = 'admin' where id = auth.uid() $$,
  'alice cannot make herself admin');
select pg_temp.fails($$ update profiles set status = 'active' where id = auth.uid() $$,
  'alice cannot change her own status');
select pg_temp.fails($$ update profile_private set dob = '1990-01-01' $$,
  'alice cannot change her DOB');
update profiles set bio = 'hi there' where id = auth.uid();
select pg_temp.ok((select bio from profiles where id = auth.uid()) = 'hi there', 'alice updates her bio');
update profiles set bio = 'hacked' where username = 'well';
select pg_temp.as_service();
select pg_temp.ok((select bio from profiles where username = 'well') = '', 'alice cannot edit well''s profile');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
update profiles set username = 'alice2' where id = auth.uid();
select pg_temp.ok((select username from profiles where id = auth.uid()) = 'alice2', 'first username change works');
select pg_temp.fails($$ update profiles set username = 'alice3' where id = auth.uid() $$,
  'second username change within 30 days blocked');

insert into messages (thread_id, sender_id, body)
  values ('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'hey well');
select pg_temp.ok((select count(*) from messages) = 2, 'alice can message her connection');
select pg_temp.fails($$ insert into messages (thread_id, sender_id, body)
  values ('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'spoof') $$,
  'alice cannot send as well');
select pg_temp.fails($$ insert into messages (thread_id, sender_id, body, from_random_chat)
  values ('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'x', true) $$,
  'clients cannot forge random-chat history');
select pg_temp.fails($$ insert into match_sessions (mode, user_a, user_b)
  values ('dating', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c') $$,
  'clients cannot create match sessions');
select pg_temp.fails($$ insert into connections (user_low, user_high)
  values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c') $$,
  'clients cannot create connections (no Keep bypass)');

-- ── carol (stranger) ───────────────────────────────────────────────────
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.ok((select count(*) from messages) = 0, 'carol cannot read alice/well DMs');
select pg_temp.ok((select count(*) from threads) = 0, 'carol cannot see the thread');
select pg_temp.fails($$ insert into messages (thread_id, sender_id, body)
  values ('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'hi') $$,
  'carol cannot inject into their thread');

-- carol gets matched with alice → can see her profile during the chat
select pg_temp.as_service();
insert into match_sessions (id, mode, user_a, user_b) values
  ('33333333-0000-0000-0000-000000000001', 'friends',
   '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.ok((select count(*) from profiles where username = 'alice2') = 1,
  'carol sees alice during an active match');
select pg_temp.ok((select count(*) from profile_private) = 1, 'carol still cannot see alice''s private data');

-- ── blocking ───────────────────────────────────────────────────────────
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.ok((select count(*) from blocks) = 0, 'alice cannot see who blocked her');
select pg_temp.fails($$ insert into messages (thread_id, sender_id, body)
  values ('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'hello?') $$,
  'blocked user cannot message');

-- ── removed connection ─────────────────────────────────────────────────
select pg_temp.as_service();
update connections set status = 'removed' where id = '11111111-0000-0000-0000-000000000001';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.ok((select count(*) from messages) = 0, 'removed connection hides the thread');
select pg_temp.ok((select count(*) from profiles where username = 'well') = 0, 'removed connection hides profile');
select pg_temp.ok((select count(*) from search_connections('')) = 0, 'removed connection leaves search');

-- ── admin ──────────────────────────────────────────────────────────────
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.ok((select count(*) from profiles) = 5, 'admin sees all profiles');
select pg_temp.ok((select count(*) from profile_private) = 0, 'even admin cannot read DOBs via the API');

select pg_temp.as_service();
\o
\echo 'ALL RLS TESTS PASSED'
