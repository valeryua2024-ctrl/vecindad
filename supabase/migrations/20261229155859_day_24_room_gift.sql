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
      and (n <> 23 or a.value::text not ilike '%yo no creo en eso%'
        or case when jsonb_typeof(a.value) = 'array' then jsonb_array_length(a.value) > 1 else false end)
  ) end;
  return v_missing;
end;
$$;

create or replace function public.get_room_gift(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_missing integer[];
  v_answers jsonb;
  v_tallies jsonb;
  v_dedication text;
begin
  v_missing := public.room_gift_missing(p_room_id);
  if cardinality(v_missing) > 0 then
    return jsonb_build_object('missing', to_jsonb(v_missing));
  end if;
  select coalesce(jsonb_agg(to_jsonb(a) order by a.day_n, a.updated_at), '[]'::jsonb)
  into v_answers
  from public.answers a
  where a.room_id = p_room_id
    and (a.day_n in (1, 2, 6, 7, 13, 16, 19, 21, 22)
      or (a.day_n = 5 and a.member_id = auth.uid()));
  select coalesce(jsonb_object_agg(day_n::text, counts), '{}'::jsonb) into v_tallies
  from (
    select day_n, jsonb_object_agg(choice, total) as counts
    from (
      select a.day_n, c.choice, count(*) as total
      from public.answers a
      cross join lateral jsonb_array_elements_text(
        case when jsonb_typeof(a.value) = 'array' then a.value else jsonb_build_array(a.value) end
      ) c(choice)
      where a.room_id = p_room_id and a.day_n in (3, 4, 8, 17, 20, 23)
      group by a.day_n, c.choice
    ) grouped
    group by day_n
  ) results;
  select a.value->>'message' into v_dedication
  from public.answers a
  where a.room_id = p_room_id and a.day_n = 11 and jsonb_typeof(a.value) = 'object'
    and a.value->>'recipient_id' = auth.uid()::text
  order by a.updated_at desc limit 1;
  return jsonb_build_object('missing', '[]'::jsonb, 'answers', v_answers,
    'tallies', v_tallies, 'dedication', v_dedication);
end;
$$;

revoke all on function public.room_gift_missing(uuid) from public;
revoke all on function public.get_room_gift(uuid) from public;
grant execute on function public.room_gift_missing(uuid) to authenticated;
grant execute on function public.get_room_gift(uuid) to authenticated;

create policy "Completed room members can view gift gozo videos"
on storage.objects for select to authenticated using (
  bucket_id = 'room-gozos' and exists (
    select 1 from public.room_members m
    where m.room_id::text = (storage.foldername(name))[1] and m.user_id = (select auth.uid())
      and cardinality(public.room_gift_missing(m.room_id)) = 0
  )
);
