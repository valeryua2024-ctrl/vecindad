create or replace function public.room_gift_missing(p_room_id uuid)
returns integer[]
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_missing integer[];
begin
  if auth.uid() is null or not exists (
    select 1 from public.room_members m where m.room_id = p_room_id and m.user_id = auth.uid()
  ) then
    raise exception 'No encontramos su perfil en esta vecindad.';
  end if;
  select coalesce(array_agg(n order by n), '{}'::integer[]) into v_missing
  from generate_series(1, 24) n
  where case when n = 10 then not exists (
    select 1 from public.secret_draws d where d.room_id = p_room_id and d.giver_id = auth.uid()
  ) else not exists (
    select 1 from public.answers a
    where a.room_id = p_room_id and a.member_id = auth.uid() and a.day_n = n
      and a.value is not null and a.value not in ('null'::jsonb, '""'::jsonb, '[]'::jsonb, 'false'::jsonb)
      and (n <> 16 or (a.value->>'kind' = 'gozo' and nullif(a.value->>'storage_path', '') is not null))
      and (n <> 23 or a.value::text not ilike '%yo no creo en eso%'
        or case when jsonb_typeof(a.value) = 'array' then jsonb_array_length(a.value) > 1 else false end)
  ) end;
  return v_missing;
end;
$$;
