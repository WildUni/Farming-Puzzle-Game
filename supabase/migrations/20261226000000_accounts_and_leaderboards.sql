-- Accounts, checked runs and leaderboards. See specs/online.md.
--
-- No table is readable or writable by players. They call the few functions granted to
-- `authenticated` at the bottom; everything that changes a run or progress is granted only to
-- `service_role`, which the Edge Functions use.

create table public.profiles (
    user_id uuid primary key references auth.users (id) on delete cascade,
    display_name text not null check (display_name ~ '^[A-Za-z0-9][A-Za-z0-9 _-]{1,14}[A-Za-z0-9]$'),
    banned boolean not null default false, -- hidden from every board
    created_at timestamptz not null default now()
);
create unique index profiles_name_key on public.profiles (lower(display_name));

-- Names may not contain these (compared as lowercase letters only). Add to it in the dashboard.
create table public.blocked_words (
    word text primary key check (word ~ '^[a-z]+$')
);
insert into public.blocked_words (word)
values ('admin'), ('moderator'), ('plotrush'), ('supabase');

create table public.player_progress (
    user_id uuid primary key references auth.users (id) on delete cascade,
    meta integer not null default 1250 check (meta >= 0), -- START_META in src/app/saves.ts
    crops jsonb not null default '{}'::jsonb, -- cropId -> { level, xp }
    version integer not null default 0 -- goes up on every save, so two saves can't overwrite
);

create table public.runs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    mode text not null check (mode in ('survival', 'timed')),
    board text check (board in ('standard', 'boosted')), -- null: ranks nowhere (typed seed)
    status text not null default 'started' check (status in ('started', 'accepted', 'rejected')),
    seed bigint not null check (seed between 0 and 4294967295),
    config jsonb not null,
    crops text[] not null,
    rules_version text not null,
    started_at timestamptz not null default now(),
    expires_at timestamptz not null default now() + interval '7 days',
    submitted_at timestamptz,
    score bigint check (score >= 0), -- the server's own
    claimed_score bigint,
    ticks integer,
    summary jsonb, -- score breakdown, orders, best combo, upgrades, crops planted
    reject_reason text,
    check (status <> 'accepted' or (score is not null and submitted_at is not null))
);
create index runs_board on public.runs (mode, board, score desc) where status = 'accepted';
create index runs_player on public.runs (user_id, started_at desc);

alter table public.profiles enable row level security;
alter table public.blocked_words enable row level security;
alter table public.player_progress enable row level security;
alter table public.runs enable row level security;
revoke all on public.profiles, public.blocked_words, public.player_progress, public.runs
    from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- For the Edge Functions

create function public.get_progress(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    result jsonb;
begin
    insert into public.player_progress (user_id) values (p_user) on conflict do nothing;
    select jsonb_build_object('meta', meta, 'crops', crops, 'version', version)
        into result from public.player_progress where user_id = p_user;
    return result;
end $$;

-- False when the progress changed since `p_version` was read.
create function public.save_progress(p_user uuid, p_meta integer, p_crops jsonb, p_version integer)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
    update public.player_progress
        set meta = p_meta, crops = p_crops, version = version + 1
        where user_id = p_user and version = p_version;
    return found;
end $$;

-- The new run's id, or null when the player started 60 in the last hour. The lock keeps
-- requests sent together from slipping past the limit.
create function public.create_run(
    p_user uuid, p_mode text, p_board text, p_seed bigint, p_config jsonb, p_crops text[],
    p_rules_version text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
    new_id uuid;
begin
    perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));
    if (select count(*) from public.runs
        where user_id = p_user and started_at > now() - interval '1 hour') >= 60 then
        return null;
    end if;
    insert into public.runs (user_id, mode, board, seed, config, crops, rules_version)
        values (p_user, p_mode, p_board, p_seed, p_config, p_crops, p_rules_version)
        returning id into new_id;
    return new_id;
end $$;

create function public.get_run(p_user uuid, p_run uuid) returns jsonb
language sql security definer set search_path = '' as $$
    select jsonb_build_object(
        'status', status, 'seed', seed, 'config', config, 'crops', to_jsonb(crops),
        'board', board, 'rulesVersion', rules_version,
        'elapsedSeconds', extract(epoch from now() - started_at),
        'expired', now() > expires_at, 'score', score, 'rejectReason', reject_reason
    ) from public.runs where id = p_run and user_id = p_user
$$;

create function public.reject_run(p_user uuid, p_run uuid, p_reason text, p_claimed bigint)
returns void
language sql security definer set search_path = '' as $$
    update public.runs
        set status = 'rejected', reject_reason = p_reason, claimed_score = p_claimed,
            submitted_at = now()
        where id = p_run and user_id = p_user and status = 'started'
$$;

-- Accepts a run and pays its XP together, so neither can happen twice or alone. Returns 'ok',
-- 'closed' (already accepted or rejected) or 'changed' (the progress moved on: read it again).
create function public.accept_run(
    p_user uuid, p_run uuid, p_score bigint, p_summary jsonb, p_ticks integer, p_crops jsonb,
    p_version integer
) returns text
language plpgsql security definer set search_path = '' as $$
begin
    perform 1 from public.runs
        where id = p_run and user_id = p_user and status = 'started' for update;
    if not found then return 'closed'; end if;
    update public.player_progress set crops = p_crops, version = version + 1
        where user_id = p_user and version = p_version;
    if not found then return 'changed'; end if;
    update public.runs
        set status = 'accepted', score = p_score, claimed_score = p_score, summary = p_summary,
            ticks = p_ticks, submitted_at = now()
        where id = p_run;
    return 'ok';
end $$;

-- Guests who haven't started a run in `p_days` days. Schedule it from the dashboard's Cron page
-- (see specs/online.md). Returns how many it deleted.
create function public.delete_stale_guests(p_days integer default 90) returns integer
language plpgsql security definer set search_path = '' as $$
declare
    deleted integer;
begin
    delete from auth.users u
        where u.is_anonymous
            and u.created_at < now() - make_interval(days => p_days)
            and not exists (
                select 1 from public.runs r
                where r.user_id = u.id and r.started_at > now() - make_interval(days => p_days)
            );
    get diagnostics deleted = row_count;
    return deleted;
end $$;

-- ---------------------------------------------------------------------------------------------
-- For players

create function public.my_profile() returns jsonb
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
        'crops', progress -> 'crops'
    );
end $$;

-- Sets the player's board name. Returns 'ok', 'guest', 'invalid', 'blocked' or 'taken'.
create function public.set_display_name(p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
    me uuid := auth.uid();
    clean text := regexp_replace(trim(p_name), '\s+', ' ', 'g');
    letters text;
begin
    if not exists (select 1 from auth.users where id = me and not coalesce(is_anonymous, false)) then
        return 'guest';
    end if;
    if clean is null or clean !~ '^[A-Za-z0-9][A-Za-z0-9 _-]{1,14}[A-Za-z0-9]$' then
        return 'invalid';
    end if;
    letters := regexp_replace(lower(clean), '[^a-z]', '', 'g');
    if exists (select 1 from public.blocked_words where position(word in letters) > 0) then
        return 'blocked';
    end if;
    insert into public.profiles (user_id, display_name) values (me, clean)
        on conflict (user_id) do update set display_name = excluded.display_name;
    return 'ok';
exception when unique_violation then
    return 'taken';
end $$;

-- Each player's best accepted run on a board, best first (the earlier run wins a tie): the top
-- `p_limit`, plus the caller's own row wherever it is. Only players with an account and a name.
create function public.leaderboard(p_mode text, p_board text, p_limit integer default 50)
returns table (place bigint, name text, score bigint, is_me boolean)
language sql stable security definer set search_path = '' as $$
    with best as (
        select distinct on (r.user_id) r.user_id, p.display_name, r.score, r.submitted_at
        from public.runs r
        join public.profiles p on p.user_id = r.user_id and not p.banned
        join auth.users u on u.id = r.user_id and not coalesce(u.is_anonymous, false)
        where r.status = 'accepted' and r.mode = p_mode and r.board = p_board
        order by r.user_id, r.score desc, r.submitted_at
    ), ranked as (
        select row_number() over (order by b.score desc, b.submitted_at, b.user_id) as place, b.*
        from best b
    )
    select ranked.place, ranked.display_name, ranked.score,
        coalesce(ranked.user_id = auth.uid(), false)
    from ranked
    where ranked.place <= least(greatest(p_limit, 1), 100) or ranked.user_id = auth.uid()
    order by ranked.place
$$;

-- Deletes the caller's account and, through the foreign keys, everything stored about them.
create function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
    delete from auth.users where id = auth.uid()
$$;

-- ---------------------------------------------------------------------------------------------
-- Who may call what. New functions are callable by everyone unless this is revoked.

revoke execute on function
    public.get_progress(uuid),
    public.save_progress(uuid, integer, jsonb, integer),
    public.create_run(uuid, text, text, bigint, jsonb, text[], text),
    public.get_run(uuid, uuid),
    public.reject_run(uuid, uuid, text, bigint),
    public.accept_run(uuid, uuid, bigint, jsonb, integer, jsonb, integer),
    public.delete_stale_guests(integer),
    public.my_profile(),
    public.set_display_name(text),
    public.leaderboard(text, text, integer),
    public.delete_my_account()
from public, anon, authenticated;

grant execute on function
    public.get_progress(uuid),
    public.save_progress(uuid, integer, jsonb, integer),
    public.create_run(uuid, text, text, bigint, jsonb, text[], text),
    public.get_run(uuid, uuid),
    public.reject_run(uuid, uuid, text, bigint),
    public.accept_run(uuid, uuid, bigint, jsonb, integer, jsonb, integer)
to service_role;

grant execute on function
    public.my_profile(),
    public.set_display_name(text),
    public.delete_my_account()
to authenticated;

grant execute on function public.leaderboard(text, text, integer) to anon, authenticated;
