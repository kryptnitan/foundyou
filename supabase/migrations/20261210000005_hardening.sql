-- Launch hardening (Supabase security advisor):
-- * pin search_path on plain functions
-- * helper functions used inside RLS policies: signed-in users only (never anonymous)
-- * trigger functions: not callable through the API at all

alter function public.age_years(date) set search_path = public;
alter function public.tg_enforce_adult() set search_path = public;
alter function public.tg_profiles_before_update() set search_path = public;
alter function public.tg_username_not_reserved() set search_path = public;

revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.is_thread_member(uuid) from public, anon;
revoke execute on function public.is_connected_with(uuid) from public, anon;
revoke execute on function public.in_active_session_with(uuid) from public, anon;
revoke execute on function public.is_blocked_between(uuid) from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_thread_member(uuid) to authenticated;
grant execute on function public.is_connected_with(uuid) to authenticated;
grant execute on function public.in_active_session_with(uuid) to authenticated;
grant execute on function public.is_blocked_between(uuid) to authenticated;

revoke execute on function public.tg_messages_touch_thread() from public, anon, authenticated;
revoke execute on function public.tg_enforce_adult() from public, anon, authenticated;
revoke execute on function public.tg_profiles_before_update() from public, anon, authenticated;
revoke execute on function public.tg_username_not_reserved() from public, anon, authenticated;
