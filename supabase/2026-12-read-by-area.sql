-- 16 Dec 2026: anyone with an area can read the data inside it (not only those with certain pages).
-- Inventory and Finished goods are built from the Line Planner records (runs, lots) and the app documents.
create or replace function public.has_any_area(p_areas text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and (p.is_owner or p.areas && p_areas));
$$;
grant execute on function public.has_any_area(text[]) to authenticated;

drop policy if exists "planner read by area" on public.planner_docs;
create policy "planner read by area" on public.planner_docs for select to authenticated
  using (public.has_any_area(array['production', 'inventory', 'finished']));

drop policy if exists "docs read by area" on public.app_docs;
create policy "docs read by area" on public.app_docs for select to authenticated
  using (public.has_any_area(array['production', 'inventory', 'finished']));
