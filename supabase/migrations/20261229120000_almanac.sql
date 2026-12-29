-- The almanac: which power-ups, events and upgrades a player has seen in a run, as keys such as
-- `event:frost` (src/app/almanac.ts). See specs/online.md ("Almanac").
--
-- The device reports them, unchecked: nothing is earned from the almanac.
alter table public.player_progress
    add column seen text[] not null default '{}' check (cardinality(seen) <= 500);

-- Adds to the caller's list. Keys already there change nothing.
create function public.add_discoveries(p_keys text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
    me uuid := auth.uid();
begin
    if not exists (select 1 from auth.users where id = me) then return; end if;
    if p_keys is null or cardinality(p_keys) > 200
        or exists (select 1 from unnest(p_keys) k where k is null or k !~ '^[a-z]{1,10}:[A-Za-z]{1,40}$')
    then
        raise exception 'bad keys';
    end if;
    perform public.get_progress(me); -- makes the row for a new player
    update public.player_progress
        set seen = (select array_agg(distinct k order by k) from unnest(seen || p_keys) k)
        where user_id = me and not seen @> p_keys;
end $$;

revoke execute on function public.add_discoveries(text[]) from public, anon, authenticated;
grant execute on function public.add_discoveries(text[]) to authenticated;

-- As before, plus `seen`.
create or replace function public.my_profile() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    me uuid := auth.uid();
    progress jsonb;
begin
    if me is null then return null; end if;
    -- A deleted account's token keeps working until it expires.
    if not exists (select 1 from auth.users where id = me) then return null; end if;
    progress := public.get_progress(me);
    return jsonb_build_object(
        'name', (select display_name from public.profiles where user_id = me),
        'guest', (select coalesce(is_anonymous, false) from auth.users where id = me),
        'meta', progress -> 'meta',
        'crops', progress -> 'crops',
        'seen', (select to_jsonb(seen) from public.player_progress where user_id = me)
    );
end $$;
