-- Kumpul.in v2 — jalankan seluruh file ini di Supabase SQL Editor.
-- Akun dibuat oleh admin melalui Supabase Auth, lalu profil dimasukkan ke public.profiles.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null check (role in ('teacher','student')),
  nisn text unique,
  created_at timestamptz not null default now(),
  constraint student_nisn_required check (role <> 'student' or nisn is not null)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text,
  deadline timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  photo_url text not null,
  photo_path text not null,
  submitted_at timestamptz not null default now(),
  unique(task_id, student_id)
);

create index if not exists tasks_teacher_idx on public.tasks(teacher_id);
create index if not exists submissions_task_idx on public.submissions(task_id);
create index if not exists submissions_student_idx on public.submissions(student_id);

create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'teacher') $$;

grant execute on function public.is_teacher() to authenticated;

alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.submissions enable row level security;

drop policy if exists "Profiles visible to signed in users" on public.profiles;
create policy "Profiles visible to signed in users" on public.profiles for select to authenticated using (id = auth.uid() or role = 'teacher' or public.is_teacher());
drop policy if exists "Students and teachers can read tasks" on public.tasks;
create policy "Students and teachers can read tasks" on public.tasks for select to authenticated using (true);
drop policy if exists "Teachers create own tasks" on public.tasks;
create policy "Teachers create own tasks" on public.tasks for insert to authenticated with check (teacher_id = auth.uid() and public.is_teacher());
drop policy if exists "Teachers update own tasks" on public.tasks;
create policy "Teachers update own tasks" on public.tasks for update to authenticated using (teacher_id=auth.uid() and public.is_teacher()) with check (teacher_id=auth.uid());
drop policy if exists "Teachers delete own tasks" on public.tasks;
create policy "Teachers delete own tasks" on public.tasks for delete to authenticated using (teacher_id=auth.uid() and public.is_teacher());

drop policy if exists "Students see own submissions and teachers see class submissions" on public.submissions;
create policy "Students see own submissions and teachers see class submissions" on public.submissions for select to authenticated using (student_id=auth.uid() or public.is_teacher());
drop policy if exists "Students submit their own work" on public.submissions;
create policy "Students submit their own work" on public.submissions for insert to authenticated with check (student_id=auth.uid() and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='student') and exists(select 1 from public.tasks t where t.id=task_id and t.deadline >= now()));

-- Bucket foto tugas. Public read dipakai agar guru dapat membuka foto melalui URL.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('task-photos','task-photos',true,10485760,array['image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do update set public=true, file_size_limit=10485760, allowed_mime_types=array['image/jpeg','image/png','image/webp','image/heic'];

drop policy if exists "Signed in users upload task photos to own folder" on storage.objects;
create policy "Signed in users upload task photos to own folder" on storage.objects for insert to authenticated with check (bucket_id='task-photos' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Signed in users view task photos" on storage.objects;
create policy "Signed in users view task photos" on storage.objects for select to authenticated using (bucket_id='task-photos');
drop policy if exists "Owners delete own task photos" on storage.objects;
create policy "Owners delete own task photos" on storage.objects for delete to authenticated using (bucket_id='task-photos' and (storage.foldername(name))[1]=auth.uid()::text);
