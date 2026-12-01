drop policy if exists "Members can read own answers and owners can read all" on public.answers;
create policy "Members can read own answers and owners can read all" on public.answers
  for select to authenticated
  using (
    public.is_room_member(room_id)
    and (
      member_id = (select auth.uid())
      or (public.is_room_owner(room_id) and day_n <> 11)
    )
  );

