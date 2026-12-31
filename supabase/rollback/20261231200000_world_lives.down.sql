-- Undoes 20261231200000_world_lives.sql. Every kept game, meeting and home is deleted; games stay on the players' own devices.
do $$
declare d text := pg_get_functiondef('public.export_my_data'::regproc);
begin execute regexp_replace(d, '    ''every_world'', [^\n]*\n', ''); end $$;
do $$
begin
  if to_regclass('realtime.messages') is not null then
    drop policy if exists "world broadcast: people in the room receive" on realtime.messages;
    drop policy if exists "world broadcast: people in the room send" on realtime.messages;
  end if;
end $$;
drop function if exists public.world_life(), public.world_keep(jsonb), public.world_enter(text, text), public.world_leave(), public.world_meet(text), public.world_lots(text), public.world_lot(int), public.world_buy(int), public.world_give_back(int), public.world_collect(),
  private.world_topic_member(text), private.world_homes_of(uuid), private.world_uid(), private.world_waiting(int, timestamptz), private.world_rent(int);
drop table if exists private.world_homes, private.world_lots, private.world_meets, private.world_here, private.world_lives;
