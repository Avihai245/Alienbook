-- Engagement counts show only what really happened. Guide posts had been seeded with large like and repost
-- numbers that no reaction rows back (about 5.2 million likes against 14 real reactions). Every count is
-- recomputed here from the reactions table, which the sync_reaction_counts trigger keeps in step from now on.
update public.transmissions t set
  resonate_count   = coalesce(r.resonate, 0),
  activate_count   = coalesce(r.activate, 0),
  transmit_count   = coalesce(r.transmit, 0),
  codex_count      = coalesce(r.codex, 0),
  dissonance_count = coalesce(r.dissonance, 0)
from (
  select t2.id,
         count(*) filter (where x.type::text = 'resonate')   as resonate,
         count(*) filter (where x.type::text = 'activate')   as activate,
         count(*) filter (where x.type::text = 'transmit')   as transmit,
         count(*) filter (where x.type::text = 'codex')      as codex,
         count(*) filter (where x.type::text = 'dissonance') as dissonance
    from public.transmissions t2
    left join public.reactions x on x.transmission_id = t2.id
   group by t2.id
) r
where r.id = t.id
  and (t.resonate_count, t.activate_count, t.transmit_count, t.codex_count, t.dissonance_count)
      is distinct from (coalesce(r.resonate, 0), coalesce(r.activate, 0), coalesce(r.transmit, 0), coalesce(r.codex, 0), coalesce(r.dissonance, 0));
