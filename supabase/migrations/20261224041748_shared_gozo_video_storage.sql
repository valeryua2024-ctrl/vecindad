insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'room-gozos',
  'room-gozos',
  false,
  26214400,
  array['video/mp4', 'video/webm', 'video/quicktime', 'video/3gpp', 'video/x-m4v']
)
on conflict (id) do update
set name = excluded.name,
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Room members can read permitted gozo videos" on storage.objects;
create policy "Room members can read permitted gozo videos"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'room-gozos'
  and exists (
    select 1
    from public.room_members member
    where member.room_id::text = (storage.foldername(name))[1]
      and member.user_id = (select auth.uid())
      and (
        member.role = 'owner'
        or (storage.foldername(name))[2] = (select auth.uid())::text
      )
  )
);

drop policy if exists "Room members can upload own gozo videos" on storage.objects;
create policy "Room members can upload own gozo videos"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'room-gozos'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and exists (
    select 1
    from public.room_members member
    where member.room_id::text = (storage.foldername(name))[1]
      and member.user_id = (select auth.uid())
  )
);

drop policy if exists "Room members can update own gozo videos" on storage.objects;
create policy "Room members can update own gozo videos"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'room-gozos'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and exists (
    select 1
    from public.room_members member
    where member.room_id::text = (storage.foldername(name))[1]
      and member.user_id = (select auth.uid())
  )
)
with check (
  bucket_id = 'room-gozos'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and exists (
    select 1
    from public.room_members member
    where member.room_id::text = (storage.foldername(name))[1]
      and member.user_id = (select auth.uid())
  )
);

drop policy if exists "Room members can delete permitted gozo videos" on storage.objects;
create policy "Room members can delete permitted gozo videos"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'room-gozos'
  and exists (
    select 1
    from public.room_members member
    where member.room_id::text = (storage.foldername(name))[1]
      and member.user_id = (select auth.uid())
      and (
        member.role = 'owner'
        or (storage.foldername(name))[2] = (select auth.uid())::text
      )
  )
);
