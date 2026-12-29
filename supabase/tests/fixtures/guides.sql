-- LOCAL databases only: stand-ins for the Guide (demo) profiles that 20261213150000_content_seed.sql writes for.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', id::uuid, 'authenticated', 'authenticated', 'guide' || n || '@local.test', '', now(),
       '{"provider":"email"}', json_build_object('handle', 'local_guide_' || n)::jsonb, now(), now()
  from unnest(array['0f1a9e24-6076-42e3-8da7-84acdefcfe60', '45711e9a-951e-4d5e-a2ba-de98be3cac2e', '693010dc-dd24-4d8e-8a92-6a3088096d9b',
                    'ba6681a5-e0c4-4ec2-8983-6a05f460488d', 'dd5be236-c822-426f-9dc7-4733f456c2a2', 'ee2645c4-90b2-4a82-991f-750f845d6de4']) with ordinality x(id, n)
on conflict (id) do nothing;
update public.profiles set is_demo = true, onboarding_complete = true where handle like 'local\_guide\_%';
