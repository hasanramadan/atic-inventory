-- 16 Dec 2026: the owner can also give the Inventory and Finished goods areas on their own
-- (e.g. Thuraya and Kholoud: Inventory + Finished goods only; ATIC chat is open to everyone signed in)
create or replace function public.owner_set_areas(p_user uuid, p_areas text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner(auth.uid()) then raise exception 'Only the owner chooses areas.'; end if;
  if coalesce(array_length(p_areas, 1), 0) = 0 then raise exception 'Choose at least one area.'; end if;
  if exists (select 1 from unnest(p_areas) a where a not in ('production', 'lab', 'preparation', 'inventory', 'finished', 'research')) then raise exception 'Unknown area.'; end if;
  update public.profiles set areas = p_areas where id = p_user;
end $$;
revoke all on function public.owner_set_areas(uuid, text[]) from public;
grant execute on function public.owner_set_areas(uuid, text[]) to authenticated;
