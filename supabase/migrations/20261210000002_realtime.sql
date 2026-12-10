-- Realtime: each signed-in user may only RECEIVE on their own private channel "user:<their id>".
-- Clients never publish: all events are sent by the server (service role) after validation.
-- Requires the channel to be joined with { config: { private: true } }.
-- (Supabase already enables RLS on realtime.messages; projects can't alter that table.)
create policy "fy: receive own user channel" on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'user:' || (select auth.uid())::text
  );
