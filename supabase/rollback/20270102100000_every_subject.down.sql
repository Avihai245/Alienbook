-- Undoes 20270102100000_every_subject.sql. Titles are kept: each goes back into the text of its post, so nothing people wrote is lost.
-- Deploy the earlier site first: the current one reads the title.
create or replace function pg_temp.back(_fn regprocedure, _from text, _to text) returns void language plpgsql as $$
begin execute replace(pg_get_functiondef(_fn), _from, _to); end $$;

delete from public.guide_shares s using private.official_notes n where n.room is not null and s.ref = 'note:' || n.ref;
delete from private.official_notes where room is not null;
select pg_temp.back('private.official_post(text)', $b$(o.room is null or exists (select 1 from public.communities c where c.slug = o.room and c.status = 'active')) and $b$, '');
select pg_temp.back('private.official_post(text)', $b$visibility, title, community_id)$b$, 'visibility)');
select pg_temp.back('private.official_post(text)', $b$'public',
              case when n.room is not null then n.title end, (select c.id from public.communities c where c.slug = n.room and c.status = 'active'))$b$, $b$'public')$b$);
alter table private.official_notes drop constraint official_notes_check, drop column room;
alter table private.official_notes add constraint official_notes_check check ((path is null) = (title is null));
drop function public.subject_feed(text, text, integer, integer), public.get_subjects();

select pg_temp.back('public.publish_posts(jsonb,jsonb)', $b$, _opts ->> 'title')$b$, ')');
do $$
declare d text := pg_get_functiondef('public.create_transmission(uuid,text,text[],text[],public.frequency_tag_type,text,uuid,uuid,uuid,text,boolean,text,text[],timestamptz,text)'::regprocedure);
begin
  drop function public.create_transmission(uuid, text, text[], text[], public.frequency_tag_type, text, uuid, uuid, uuid, text, boolean, text, text[], timestamptz, text);
  execute replace(replace(replace(d, ', _title text DEFAULT NULL::text)', ')'), 'post_type, title)', 'post_type)'), 'ptype, _title);', 'ptype);');
  d := pg_get_functiondef('public.list_communities(text,text,text,integer,integer,text)'::regprocedure);
  drop function public.list_communities(text, text, text, integer, integer, text);
  execute replace(replace(replace(d, ', _subject text DEFAULT NULL::text)', ')'), ' and (_subject is null or c.subject = _subject)', ''), ' ''subject'', p.subject,', '');
end $$;
revoke all on function public.create_transmission(uuid, text, text[], text[], public.frequency_tag_type, text, uuid, uuid, uuid, text, boolean, text, text[], timestamptz) from public, anon;
grant execute on function public.create_transmission(uuid, text, text[], text[], public.frequency_tag_type, text, uuid, uuid, uuid, text, boolean, text, text[], timestamptz) to authenticated, service_role;
revoke all on function public.list_communities(text, text, text, integer, integer) from public;
grant execute on function public.list_communities(text, text, text, integer, integer) to anon, authenticated, service_role;
select pg_temp.back('public.get_community(text)', $b$ 'subject', c.subject,$b$, '');
select pg_temp.back('private.profiles_before_delete()', ' title = null,', '');
select pg_temp.back('public.delete_transmission(uuid)', ' title = null,', '');
select pg_temp.back('private.post_alerts_send()', 'coalesce(new.title, new.content)', 'new.content');
select pg_temp.back('private.admin_content_json(public.transmissions)', $b$concat_ws(E'\n\n', t.title, nullif(t.content, ''))$b$, 't.content');
select pg_temp.back('private.post_json(public.transmissions,uuid,integer)', $b$    'title', case when t.deleted_at is null then t.title end,
$b$, '');
select pg_temp.back('private.transmissions_before_insert()', $b$  new.title := nullif(btrim(regexp_replace(coalesce(new.title, ''), '\s+', ' ', 'g')), '');
  if new.title is not null then
    if new.parent_id is not null or new.community_id is null or coalesce(new.is_burst, false) then raise exception 'only a discussion in a community has a title' using errcode = '22023'; end if;
    if char_length(new.title) not between 5 and 200 then raise exception 'a title has 5 to 200 characters' using errcode = '22023'; end if;
  end if;
$b$, '');
select pg_temp.back('private.transmissions_before_insert()', ' and new.title is null and coalesce', ' and coalesce');
alter table public.transmissions disable trigger user;
update public.transmissions set content = concat_ws(E'\n\n', title, nullif(content, '')) where title is not null and deleted_at is null;
alter table public.transmissions enable trigger user;
alter table public.transmissions alter column search_tsv set expression as (to_tsvector('simple', coalesce(content, '')));
alter table public.transmissions drop constraint transmissions_title_check, drop column title;
drop index public.idx_communities_subject;
alter table public.communities drop constraint communities_subject_check, drop column subject;
delete from supabase_migrations.schema_migrations where name = 'every_subject';
