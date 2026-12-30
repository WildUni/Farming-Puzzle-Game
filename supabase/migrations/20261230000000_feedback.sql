-- Players' feedback, written on the landing page. See specs/online.md ("Feedback").
-- Read it in the dashboard's table editor: players can only add to it.
create table public.feedback (
    id bigint generated always as identity primary key,
    user_id uuid not null references auth.users (id) on delete cascade,
    message text not null check (char_length(message) between 1 and 1000), -- MAX_FEEDBACK
    created_at timestamptz not null default now()
);
create index feedback_user_key on public.feedback (user_id, created_at);

alter table public.feedback enable row level security;
revoke all on public.feedback from public, anon, authenticated;

-- Saves a message: 'ok', or 'limited' past 5 in a day.
create function public.send_feedback(p_message text) returns text
language plpgsql security definer set search_path = '' as $$
declare
    me uuid := auth.uid();
    clean text := btrim(p_message, E' \t\r\n');
begin
    if not exists (select 1 from auth.users where id = me) then
        raise exception 'no player';
    end if;
    if clean is null or char_length(clean) not between 1 and 1000 then
        raise exception 'bad message';
    end if;
    perform pg_advisory_xact_lock(hashtext('feedback:' || me::text)); -- one at a time, for the count
    if (select count(*) from public.feedback
        where user_id = me and created_at > now() - interval '1 day') >= 5
    then
        return 'limited';
    end if;
    insert into public.feedback (user_id, message) values (me, clean);
    return 'ok';
end $$;

revoke execute on function public.send_feedback(text) from public, anon, authenticated;
grant execute on function public.send_feedback(text) to authenticated;
