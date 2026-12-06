create or replace function public.validate_secret_message_recipient()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_recipient_id uuid;
begin
  if new.day_n <> 11 then return new; end if;
  if jsonb_typeof(new.value) <> 'object' or nullif(trim(new.value->>'message'), '') is null then
    raise exception 'Escriba el mensaje para su amiga secreta.';
  end if;
  begin
    v_recipient_id := (new.value->>'recipient_id')::uuid;
  exception when invalid_text_representation then
    raise exception 'No encontramos a la destinataria de este mensaje.';
  end;
  if not exists (
    select 1 from public.secret_draws d
    where d.room_id = new.room_id and d.giver_id = new.member_id and d.recipient_id = v_recipient_id
  ) then
    raise exception 'Este mensaje no coincide con el papelito que le tocó.';
  end if;
  return new;
end;
$$;

drop trigger if exists validate_secret_message_recipient on public.answers;
create trigger validate_secret_message_recipient
before insert or update of value, day_n, member_id, room_id on public.answers
for each row execute function public.validate_secret_message_recipient();

revoke all on function public.validate_secret_message_recipient() from public;

notify pgrst, 'reload schema';
