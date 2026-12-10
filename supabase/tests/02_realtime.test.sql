\set ON_ERROR_STOP 1
set client_min_messages = notice;
\o /dev/null
insert into realtime.messages (topic, extension, payload) values
  ('user:00000000-0000-0000-0000-0000000000a1', 'broadcast', '{}'),
  ('user:00000000-0000-0000-0000-0000000000b2', 'broadcast', '{}');

create or replace function pg_temp.visible(me text, chan text) returns bigint language plpgsql as $$
declare n bigint;
begin
  perform set_config('request.jwt.claim.sub', me, true);
  perform set_config('realtime.topic', chan, true);
  set local role authenticated;
  select count(*) into n from realtime.messages m where m.topic = chan;
  reset role;
  return n;
end $$;

do $$ begin
  if pg_temp.visible('00000000-0000-0000-0000-0000000000a1', 'user:00000000-0000-0000-0000-0000000000a1') <> 1 then
    raise exception 'FAIL: user can receive on own channel'; end if;
  raise notice 'ok - user can receive on own channel';
  if pg_temp.visible('00000000-0000-0000-0000-0000000000a1', 'user:00000000-0000-0000-0000-0000000000b2') <> 0 then
    raise exception 'FAIL: user cannot listen to someone else''s channel'; end if;
  raise notice 'ok - user cannot listen to someone else''s channel';
end $$;
\o
\echo 'ALL REALTIME TESTS PASSED'
