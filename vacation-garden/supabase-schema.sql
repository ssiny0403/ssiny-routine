-- 방학 정원: Supabase SQL Editor에 통째로 붙여 넣고 Run 하세요.
-- 한 번만 실행하면 됩니다.

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  role text not null check (role in ('teacher','student')),
  code text,
  created_at timestamptz not null default now()
);

create table if not exists settings (
  id int primary key default 1 check (id = 1),
  start_date date not null default current_date,
  end_date date not null default (current_date + 59),
  days int[] not null default '{1,2,3,4,5}'  -- 인증하는 요일 (0=일 ... 6=토)
);
insert into settings (id) values (1) on conflict do nothing;

create table if not exists submissions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles(id) on delete cascade,
  day date not null,                       -- 인증 대상 날짜
  submitted_on date not null default ((now() at time zone 'Asia/Seoul')::date),
  path text not null,                      -- storage 경로
  comment text,
  stamp text,
  seen boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists submissions_student_day on submissions (student_id, day);

create table if not exists gardens (
  student_id uuid primary key references profiles(id) on delete cascade,
  plant text not null default 'sunflower',
  hidden text[] not null default '{}'
);

-- 선생님 여부 확인 (RLS 재귀 방지용)
create or replace function is_teacher() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'teacher');
$$;

alter table profiles enable row level security;
alter table settings enable row level security;
alter table submissions enable row level security;
alter table gardens enable row level security;

-- profiles: 본인 것만 읽기, 선생님은 전체 관리
create policy "profiles read" on profiles for select using (id = auth.uid() or is_teacher());
create policy "profiles teacher write" on profiles for all using (is_teacher()) with check (is_teacher());

-- settings: 로그인한 사람 모두 읽기, 선생님만 수정
create policy "settings read" on settings for select using (auth.uid() is not null);
create policy "settings teacher write" on settings for all using (is_teacher()) with check (is_teacher());

-- submissions: 본인 것만 보기/올리기/삭제, 선생님은 전체 보기 + 코멘트
create policy "sub read" on submissions for select using (student_id = auth.uid() or is_teacher());
create policy "sub insert" on submissions for insert with check (
  student_id = auth.uid()
  and day <= ((now() at time zone 'Asia/Seoul')::date)
  and submitted_on = ((now() at time zone 'Asia/Seoul')::date)
  and exists (select 1 from profiles where id = auth.uid() and role = 'student')
);
create policy "sub delete" on submissions for delete using (student_id = auth.uid() or is_teacher());
create policy "sub teacher update" on submissions for update using (is_teacher()) with check (is_teacher());

-- gardens: 본인 것만 읽기/쓰기, 선생님은 전체 읽기
create policy "garden read" on gardens for select using (student_id = auth.uid() or is_teacher());
create policy "garden insert" on gardens for insert with check (student_id = auth.uid());
create policy "garden update" on gardens for update using (student_id = auth.uid()) with check (student_id = auth.uid());

-- 학생 삭제 (선생님만 호출 가능)
create or replace function delete_student(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_teacher() then raise exception 'not allowed'; end if;
  if exists (select 1 from profiles where id = uid and role = 'student') then
    delete from auth.users where id = uid;
  end if;
end;
$$;

-- 사진 저장소 (비공개)
insert into storage.buckets (id, name, public) values ('photos', 'photos', false) on conflict do nothing;

create policy "photo insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photo read own or teacher" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and ((storage.foldername(name))[1] = auth.uid()::text or is_teacher()));
create policy "photo delete own or teacher" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and ((storage.foldername(name))[1] = auth.uid()::text or is_teacher()));

-- 선생님 계정 지정 (Authentication > Users 에서 선생님 이메일 계정을 먼저 만든 뒤 실행)
-- insert into profiles (id, name, role) select id, '선생님', 'teacher' from auth.users where email = '선생님이메일@example.com';
