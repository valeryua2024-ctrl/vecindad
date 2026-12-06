create table if not exists public.secret_draws (
  room_id uuid not null references public.rooms(id) on delete cascade,
  giver_id uuid not null,
  recipient_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (room_id, giver_id),
  unique (room_id, recipient_id),
  foreign key (room_id, giver_id) references public.room_members(room_id, user_id) on delete cascade
);

alter table public.secret_draws enable row level security;

create table if not exists public.removed_room_members (
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  removed_at timestamptz not null default now(),
  removed_by uuid not null references auth.users(id),
  primary key (room_id, user_id)
);

alter table public.removed_room_members enable row level security;

create or replace function public.prevent_removed_member_rejoin()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if exists (
    select 1 from public.removed_room_members r
    where r.room_id = new.room_id and r.user_id = new.user_id
  ) then
    raise exception 'La dueña retiró su acceso a esta vecindad.';
  end if;
  return new;
end;
$$;

drop trigger if exists reject_removed_room_member on public.room_members;
create trigger reject_removed_room_member
before insert on public.room_members
for each row execute function public.prevent_removed_member_rejoin();

create or replace function public.remove_room_member(p_room_id uuid, p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_orphan_giver uuid;
  v_open_recipient uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from public.room_members m
    where m.room_id = p_room_id and m.user_id = auth.uid() and m.role = 'owner'
  ) then
    raise exception 'Solo la dueña de esta vecindad puede retirar integrantes.';
  end if;
  if p_member_id = auth.uid() then
    raise exception 'La dueña no se puede retirar desde esta opción.';
  end if;
  if not exists (
    select 1 from public.room_members m
    where m.room_id = p_room_id and m.user_id = p_member_id and m.role = 'member'
  ) then
    raise exception 'No encontramos a esa integrante en esta vecindad.';
  end if;

  select d.giver_id into v_orphan_giver
  from public.secret_draws d where d.room_id = p_room_id and d.recipient_id = p_member_id;
  select d.recipient_id into v_open_recipient
  from public.secret_draws d where d.room_id = p_room_id and d.giver_id = p_member_id;

  insert into public.removed_room_members (room_id, user_id, removed_by)
  values (p_room_id, p_member_id, auth.uid())
  on conflict (room_id, user_id) do update set removed_at = now(), removed_by = auth.uid();

  delete from public.answers a
  where a.room_id = p_room_id
    and a.day_n = 11
    and a.value->>'recipient_id' = p_member_id::text;

  delete from public.secret_draws d
  where d.room_id = p_room_id and d.recipient_id = p_member_id;

  delete from public.room_members m
  where m.room_id = p_room_id and m.user_id = p_member_id and m.role = 'member';

  if v_orphan_giver is not null and v_open_recipient is not null
     and v_orphan_giver <> v_open_recipient
     and exists (select 1 from public.room_members m where m.room_id = p_room_id and m.user_id = v_orphan_giver)
     and exists (select 1 from public.room_members m where m.room_id = p_room_id and m.user_id = v_open_recipient) then
    insert into public.secret_draws (room_id, giver_id, recipient_id)
    values (p_room_id, v_orphan_giver, v_open_recipient)
    on conflict (room_id, giver_id) do update set recipient_id = excluded.recipient_id;
  end if;
end;
$$;

create or replace function public.get_or_create_secret_draw(p_room_id uuid)
returns table(recipient_id uuid, recipient_name text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
  v_draw_count integer;
begin
  if auth.uid() is null or not exists (
    select 1 from public.room_members m where m.room_id = p_room_id and m.user_id = auth.uid()
  ) then
    raise exception 'No encontramos su perfil en esta vecindad.';
  end if;

  perform 1 from public.rooms r where r.id = p_room_id for update;
  if not found then raise exception 'No encontramos esta vecindad.'; end if;
  select count(*) into v_count from public.room_members m where m.room_id = p_room_id;
  if v_count < 2 then raise exception 'Se necesitan al menos dos vecinas para el amigo secreto.'; end if;
  select count(*) into v_draw_count from public.secret_draws d where d.room_id = p_room_id;

  if v_draw_count = 0 then
    insert into public.secret_draws (room_id, giver_id, recipient_id)
    with shuffled as (
      select m.user_id, row_number() over (order by gen_random_uuid()) as position,
             count(*) over () as total
      from public.room_members m where m.room_id = p_room_id
    )
    select p_room_id, giver.user_id,
           coalesce((select target.user_id from shuffled target where target.position = giver.position + 1),
                    (select target.user_id from shuffled target where target.position = 1))
    from shuffled giver;
  elsif v_draw_count < v_count and not exists (
    select 1 from public.answers a where a.room_id = p_room_id and a.day_n = 11
  ) then
    delete from public.secret_draws d where d.room_id = p_room_id;
    insert into public.secret_draws (room_id, giver_id, recipient_id)
    with shuffled as (
      select m.user_id, row_number() over (order by gen_random_uuid()) as position
      from public.room_members m where m.room_id = p_room_id
    )
    select p_room_id, giver.user_id,
           coalesce((select target.user_id from shuffled target where target.position = giver.position + 1),
                    (select target.user_id from shuffled target where target.position = 1))
    from shuffled giver;
  end if;

  return query
  select d.recipient_id, m.display_name
  from public.secret_draws d
  join public.room_members m on m.room_id = d.room_id and m.user_id = d.recipient_id
  where d.room_id = p_room_id and d.giver_id = auth.uid();
  if not found then raise exception 'No se pudo asignar su papelito. Pídale a la dueña que revise la sala.'; end if;
end;
$$;

create or replace function public.get_video_dedications(p_room_id uuid)
returns table(recipient_id uuid, recipient_name text, message text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.room_members m
    where m.room_id = p_room_id and m.user_id = auth.uid() and m.role = 'owner'
  ) then
    raise exception 'Solo la dueña puede preparar el videíto de esta vecindad.';
  end if;
  return query
  select m.user_id, m.display_name, a.value->>'message'
  from public.answers a
  join public.room_members m on m.room_id = a.room_id and m.user_id::text = a.value->>'recipient_id'
  where a.room_id = p_room_id and a.day_n = 11
    and jsonb_typeof(a.value) = 'object'
    and nullif(a.value->>'message', '') is not null
  order by m.joined_at, m.display_name;
end;
$$;

create or replace function public.get_my_secret_dedication(p_room_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_message text;
begin
  if auth.uid() is null or not exists (
    select 1 from public.room_members m where m.room_id = p_room_id and m.user_id = auth.uid()
  ) then
    raise exception 'No encontramos su perfil en esta vecindad.';
  end if;
  select a.value->>'message' into v_message
  from public.answers a
  where a.room_id = p_room_id and a.day_n = 11
    and a.value->>'recipient_id' = auth.uid()::text
    and jsonb_typeof(a.value) = 'object'
  order by a.updated_at desc limit 1;
  return v_message;
end;
$$;

revoke all on function public.remove_room_member(uuid, uuid) from public;
revoke all on function public.get_or_create_secret_draw(uuid) from public;
revoke all on function public.get_video_dedications(uuid) from public;
revoke all on function public.get_my_secret_dedication(uuid) from public;
revoke all on function public.prevent_removed_member_rejoin() from public;
grant execute on function public.remove_room_member(uuid, uuid) to authenticated;
grant execute on function public.get_or_create_secret_draw(uuid) to authenticated;
grant execute on function public.get_video_dedications(uuid) to authenticated;
grant execute on function public.get_my_secret_dedication(uuid) to authenticated;

notify pgrst, 'reload schema';
