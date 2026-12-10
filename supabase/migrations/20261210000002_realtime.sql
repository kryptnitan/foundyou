-- Realtime: each signed-in user may only RECEIVE on their own private channel "user:<their id>".
-- Clients never publish: all events are sent by the server (service role) after validation.
-- Requires the channel to be joined with { config: { private: true } }.

alter table realtime.messages enable row level security;

drop policy if exists "fy: receive own user channel" on realtime.messages;
create policy "fy: receive own user channel" on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'user:' || (select auth.uid())::text
  );
