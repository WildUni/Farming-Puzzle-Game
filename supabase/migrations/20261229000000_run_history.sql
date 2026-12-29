-- The Profile page's stats and run history. See specs/online.md ("Run history").
--
-- The caller's accepted runs only: `stats` per mode over all of them, and `runs`, the latest 50
-- of each mode, newest first. A run is a new best when it beat every earlier run of its mode and
-- kind (Classic or Standard), as the end-of-run summary says.
create function public.my_history() returns jsonb
language sql stable security definer set search_path = '' as $$
    with typed as (
        select id, mode, score, ticks, summary, started_at,
            coalesce((config ->> 'standard')::boolean, false) as standard
        from public.runs
        where user_id = auth.uid() and status = 'accepted'
    ), mine as materialized (
        select typed.*,
            score > coalesce(max(score) over (
                partition by mode, standard order by started_at, id
                rows between unbounded preceding and 1 preceding
            ), 0) as new_best,
            row_number() over (partition by mode order by started_at desc, id desc) as recent
        from typed
    )
    select jsonb_build_object(
        'stats', (
            select coalesce(jsonb_object_agg(s.mode, to_jsonb(s) - 'mode'), '{}'::jsonb)
            from (
                select m.mode,
                    count(*) as runs,
                    max(m.score) as best,
                    coalesce(sum((m.summary ->> 'ordersFilled')::integer), 0) as filled,
                    coalesce(sum((m.summary ->> 'ordersFailed')::integer), 0) as failed,
                    coalesce(max(m.ticks), 0) as "longestTicks",
                    coalesce(max((m.summary ->> 'bestCombo')::integer), 0) as "bestCombo",
                    (
                        select c.key
                        from mine r, jsonb_each_text(r.summary -> 'cropsPlanted') c
                        where r.mode = m.mode
                        group by c.key order by sum(c.value::integer) desc, c.key limit 1
                    ) as crop,
                    (
                        select u.value ->> 'id'
                        from mine r, jsonb_array_elements(r.summary -> 'upgrades') u
                        where r.mode = m.mode
                        group by 1 order by count(*) desc, 1 limit 1
                    ) as upgrade
                from mine m group by m.mode
            ) s
        ),
        'runs', (
            select coalesce(jsonb_agg(jsonb_build_object(
                'mode', mode,
                'standard', standard,
                'score', score,
                'ticks', coalesce(ticks, 0),
                'filled', coalesce((summary ->> 'ordersFilled')::integer, 0),
                'playedAt', started_at,
                'newBest', new_best
            ) order by started_at desc, id desc), '[]'::jsonb)
            from mine where recent <= 50
        )
    )
$$;

revoke execute on function public.my_history() from public, anon, authenticated;
grant execute on function public.my_history() to authenticated;
