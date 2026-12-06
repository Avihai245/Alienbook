-- Public bucket for Alienbook's own brand art (lineage portraits) and the switch for the one-time bootstrap-art run.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand', 'brand', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
insert into public.app_settings (key, value, is_public, description) values
  ('features.bootstrap_art', 'false'::jsonb, false, 'Opens the bootstrap-art function while lineage and demo portraits are generated')
on conflict (key) do nothing;
