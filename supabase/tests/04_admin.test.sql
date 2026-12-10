-- Admin functions. Run with: pnpm test:db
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
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000f1'), ('00000000-0000-0000-0000-0000000000f2');
insert into profiles (id, username, role, country, languages, interests, last_seen_at) values
  ('00000000-0000-0000-0000-0000000000f1', 'boss', 'admin', 'NG', '{en,yo}', '{music}', now()),
  ('00000000-0000-0000-0000-0000000000f2', 'troll', 'user', 'GH', '{en}', '{memes}', now() - interval '3 days');
insert into profile_private (user_id, dob, gender) values
  ('00000000-0000-0000-0000-0000000000f1', '1999-01-01', 'man'),
  ('00000000-0000-0000-0000-0000000000f2', '1980-01-01', 'unspecified');
insert into match_sessions (mode, user_a, user_b, started_at, ended_at, end_reason) values
  ('dating', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2', now() - interval '1 hour', now() - interval '50 minutes', 'skipped');

-- signed-in users (even admins) can't call admin functions directly; only the server can
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
select pg_temp.fails($$ select admin_overview('UTC') $$, 'admin_overview is server-only');
select pg_temp.fails($$ select * from admin_users('', 'all', 10, 0) $$, 'admin_users is server-only');
select pg_temp.fails($$ select admin_set_status('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2', 'banned') $$,
  'admin_set_status is server-only');

select pg_temp.as_service();
create temp table o as select admin_overview('Africa/Lagos') as j;
select pg_temp.ok((select (j->'users'->>'total')::int from o) >= 2, 'overview counts users');
select pg_temp.ok((select (j->'users'->>'active_24h')::int from o) >= 1, 'overview counts active users');
select pg_temp.ok((select (j->'chats'->'by_mode_7d'->>'dating')::int from o) >= 1, 'overview counts chats by mode');
select pg_temp.ok((select jsonb_array_length(j->'series') from o) = 30, '30 days of daily series');
select pg_temp.ok((select (j->'ages'->>'45+')::int from o) >= 1, 'ages only as buckets');
select pg_temp.ok((select j::text from o) not like '%1980-01-01%', 'no date of birth leaks into the overview');
select pg_temp.ok((select j->'countries' from o) @> '[{"key":"NG"}]', 'top countries');

select pg_temp.ok((select count(*) from admin_users('tro', 'all', 10, 0)) = 1, 'users search by prefix');
select pg_temp.ok((select chats from admin_users('troll', 'all', 10, 0)) = 1, 'users list includes chat counts');
select pg_temp.ok((select count(*) from admin_users('%', 'all', 10, 0)) = 0, 'search wildcard escaped');

select pg_temp.fails($$ select admin_set_status('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f1', 'banned') $$,
  'non-admins cannot change status');
select pg_temp.fails($$ select admin_set_status('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1', 'banned') $$,
  'admins cannot ban themselves');
select admin_set_status('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2', 'suspended', 'spamming links');
select pg_temp.ok((select status from profiles where username = 'troll') = 'suspended', 'admin can suspend');
select pg_temp.ok((select count(*) from admin_users('', 'suspended', 10, 0)) >= 1, 'filter by status');
select pg_temp.ok((select action from admin_recent_actions(5) limit 1) = 'suspend', 'action is logged');
select pg_temp.ok((select by_username from admin_recent_actions(5) limit 1) = 'boss', 'log records who did it');
select admin_set_status('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2', 'active');
select pg_temp.ok((select status from profiles where username = 'troll') = 'active', 'admin can reinstate');

\o
\echo 'ALL ADMIN TESTS PASSED'
