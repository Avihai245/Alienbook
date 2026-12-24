-- Member numbers. Every real member gets a permanent number in sign-up order: No. 1 is the first person who joined.
-- The first 1,000 are shown as founding members. Guides (is_demo) and test accounts get no number. A number is never
-- reused or changed, so it stays true when someone leaves. Additive: one new column, one sequence, one trigger.

alter table public.profiles add column if not exists member_no int unique;
create sequence if not exists public.member_no_seq;

-- Number everyone who joined so far, in the order they joined.
with ranked as (
  select id, row_number() over (order by created_at, id) as n
    from public.profiles
   where not is_demo and not coalesce(is_test, false) and member_no is null
)
update public.profiles p set member_no = r.n + coalesce((select max(member_no) from public.profiles), 0)
  from ranked r where p.id = r.id;
select setval('public.member_no_seq', greatest(1, coalesce((select max(member_no) from public.profiles), 0)), (select max(member_no) from public.profiles) is not null);

create or replace function private.assign_member_no() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.member_no is null and not coalesce(new.is_demo, false) and not coalesce(new.is_test, false) then
    new.member_no := nextval('public.member_no_seq');
  end if;
  return new;
end $$;
drop trigger if exists profiles_member_no on public.profiles;
create trigger profiles_member_no before insert on public.profiles for each row execute function private.assign_member_no();

-- Public, like the join date.
grant select (member_no) on public.profiles to anon, authenticated;
