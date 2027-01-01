-- Limits how often a run is checked. See specs/online.md ("Runs").
--
-- Checking replays the whole run, and one too long for the function's time limit stops it before it
-- can answer. So each try is counted before it starts, and a run that used up its tries is rejected.
alter table public.runs add column checks integer not null default 0;

-- Counts one more try. False when the run is closed or has had `p_max` already.
create function public.begin_check(p_user uuid, p_run uuid, p_max integer) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
    update public.runs set checks = checks + 1
        where id = p_run and user_id = p_user and status = 'started' and checks < p_max;
    return found;
end $$;

revoke execute on function public.begin_check(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.begin_check(uuid, uuid, integer) to service_role;
