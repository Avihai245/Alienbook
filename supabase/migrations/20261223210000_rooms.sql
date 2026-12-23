-- Five official rooms replace the twelve Guide-run communities (council seat 4; approved by the owner on 23 Dec 2026).
-- Sky Watch, The Record, Ancient Records, Lineages (a flair per lineage) and Mind & Practice, owned by @office.
-- Posts and members move to the new rooms; the old communities are archived and point to their new room, so the old
-- addresses redirect. Nothing is deleted.

alter table public.communities add column if not exists merged_into uuid references public.communities(id);

insert into public.communities (slug, name, description, topic, visibility, owner_id, status, cover_preset)
select v.slug, v.name, v.description, v.topic, 'public', o.id, 'active', v.cover
from (select id from public.profiles where handle = 'office') o,
(values
  ('sky-watch', 'Sky Watch', 'Sightings, night-sky photos and what they turned out to be. Post the time, place and direction; the room helps identify it.', 'sky', 'void'),
  ('the-record', 'The Record', 'Files, hearings, programs and the people in them. Cite the document, and say what it shows and what it does not.', 'disclosure', 'grid'),
  ('ancient-records', 'Ancient Records', 'Sumer, Egypt, the first astronomers and the sky in old texts. Tradition and evidence, side by side.', 'ancient', 'sunrise'),
  ('lineages', 'Lineages', 'The star lineages of contact and channelled traditions: what each one claims, where it comes from, and what people make of it. Pick your lineage flair.', 'lineages', 'nebula'),
  ('mind-practice', 'Mind & Practice', 'Breath, sound and attention: practices, the research on them, and how they go for you.', 'practice', 'waves')
) as v(slug, name, description, topic, cover)
on conflict (slug) do nothing;

insert into public.community_flair (community_id, label, color)
select c.id, f.label, f.color
from public.communities c
join (values
  ('sky-watch', 'Sighting', '#D3F82B'), ('sky-watch', 'Photo', '#7EC8E3'), ('sky-watch', 'Identified', '#7EE081'), ('sky-watch', 'Unresolved', '#E8C547'), ('sky-watch', 'Question', '#C7C7CC'),
  ('the-record', 'Document', '#7EE081'), ('the-record', 'Hearing', '#7EC8E3'), ('the-record', 'Analysis', '#D3F82B'), ('the-record', 'Question', '#C7C7CC'),
  ('ancient-records', 'Site', '#E8C547'), ('ancient-records', 'Text', '#7EC8E3'), ('ancient-records', 'Analysis', '#D3F82B'), ('ancient-records', 'Question', '#C7C7CC'),
  ('lineages', 'Pleiadian', '#9DB8FF'), ('lineages', 'Sirian', '#7EC8E3'), ('lineages', 'Arcturian', '#B9A6FF'), ('lineages', 'Lyran', '#E8C547'),
  ('lineages', 'Andromedan', '#C9B6FF'), ('lineages', 'Orion', '#FF9F7A'), ('lineages', 'Mantis', '#7EE081'), ('lineages', 'Reptilian', '#A8D672'), ('lineages', 'Other', '#C7C7CC'),
  ('mind-practice', 'Practice', '#D3F82B'), ('mind-practice', 'Research', '#7EC8E3'), ('mind-practice', 'Experience', '#C7C7CC')
) as f(slug, label, color) on f.slug = c.slug
where not exists (select 1 from public.community_flair x where x.community_id = c.id and x.label = f.label);

-- Old room → new room (and the flair its posts get).
create temporary table room_map (old_slug text, new_slug text, flair text) on commit drop;
insert into room_map values
  ('lyran', 'lineages', 'Lyran'), ('andromedan', 'lineages', 'Andromedan'), ('arcturian', 'lineages', 'Arcturian'),
  ('pleiadian', 'lineages', 'Pleiadian'), ('sirian', 'lineages', 'Sirian'), ('mantis', 'lineages', 'Mantis'),
  ('orion', 'lineages', 'Orion'), ('reptilian', 'lineages', 'Reptilian'), ('frequency', 'mind-practice', 'Research'),
  ('ancient-astronauts', 'ancient-records', 'Question'), ('anunnaki', 'ancient-records', 'Text'), ('origins', 'ancient-records', 'Question');

update public.transmissions t
   set community_id = n.id, flair_id = f.id
  from room_map m
  join public.communities o on o.slug = m.old_slug
  join public.communities n on n.slug = m.new_slug
  left join public.community_flair f on f.community_id = n.id and f.label = m.flair
 where t.community_id = o.id;

insert into public.community_members (community_id, user_id, role)
select distinct n.id, cm.user_id, 'member'
  from room_map m
  join public.communities o on o.slug = m.old_slug
  join public.communities n on n.slug = m.new_slug
  join public.community_members cm on cm.community_id = o.id
 where cm.user_id <> n.owner_id
on conflict do nothing;

update public.communities o
   set status = 'archived', merged_into = n.id
  from room_map m
  join public.communities n on n.slug = m.new_slug
 where o.slug = m.old_slug;
