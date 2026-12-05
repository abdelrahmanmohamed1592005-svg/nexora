-- =====================================================================
-- Nexora Academy: AI-assisted courses (run AFTER db/schema.sql). Idempotent.
-- Flow: AI drafts (status=draft) -> editor sends to review -> an ADMIN of the
-- academy organization publishes (human approval is enforced in the database).
-- Quiz answer keys live in a separate table that learners can never read;
-- grading and certificates are issued only by SECURITY DEFINER functions.
-- =====================================================================

create table if not exists public.courses (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  title        text not null check (char_length(title) between 3 and 140),
  summary      text not null default '' check (char_length(summary) <= 1200),
  level        text not null default 'beginner' check (level in ('beginner','intermediate','advanced')),
  lang         text not null default 'ar' check (lang in ('ar','en')),
  status       text not null default 'draft' check (status in ('draft','review','published','archived')),
  ai_generated boolean not null default false,
  ai_model     text,
  objectives   jsonb not null default '[]'::jsonb,
  created_by   uuid default auth.uid(),
  reviewed_by  uuid,
  created_at   timestamptz not null default now(),
  published_at timestamptz
);
create index if not exists courses_status_idx on public.courses (status, created_at desc);

create table if not exists public.lessons (
  id          uuid primary key default gen_random_uuid(),
  course_id   uuid not null references public.courses(id) on delete cascade,
  idx         int  not null check (idx between 1 and 60),
  title       text not null check (char_length(title) between 2 and 160),
  objectives  jsonb not null default '[]'::jsonb,
  content_md  text not null default '' check (char_length(content_md) <= 30000),
  quiz        jsonb not null default '[]'::jsonb check (jsonb_typeof(quiz) = 'array'),  -- [{q, options[]}] (no answers)
  unique (course_id, idx)
);

create table if not exists public.quiz_keys (
  lesson_id    uuid primary key references public.lessons(id) on delete cascade,
  answers      jsonb not null check (jsonb_typeof(answers) = 'array'),                 -- [correctIndex,...]
  explanations jsonb not null default '[]'::jsonb
);

create table if not exists public.enrollments (
  course_id  uuid not null references public.courses(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (course_id, user_id)
);

create table if not exists public.lesson_progress (
  user_id    uuid not null references auth.users(id) on delete cascade,
  lesson_id  uuid not null references public.lessons(id) on delete cascade,
  score      int  not null default 0,
  passed     boolean not null default false,
  attempts   int  not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create table if not exists public.certificates (
  code        text primary key,
  course_id   uuid not null references public.courses(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  holder_name text not null check (char_length(holder_name) between 2 and 80),
  issued_at   timestamptz not null default now(),
  unique (course_id, user_id)
);

-- ---------- Helpers ---------------------------------------------------
create or replace function public.course_org(_course uuid) returns uuid
language sql stable security definer set search_path = public as $$ select org_id from public.courses where id = _course $$;

-- ---------- Publish gate (human approval) ------------------------------
create or replace function public.courses_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.org_id <> old.org_id then raise exception 'org_id is immutable'; end if;
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    if not public.has_role(new.org_id, 'admin') then
      raise exception 'only an admin can publish a course' using errcode = '42501';
    end if;
    new.reviewed_by := auth.uid(); new.published_at := now();
  end if;
  if tg_op = 'UPDATE' and old.status = 'published' and new.status = 'published'
     and (new.title <> old.title or new.summary <> old.summary) and not public.has_role(new.org_id, 'admin') then
    raise exception 'only an admin can edit a published course' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists trg_courses_guard on public.courses;
create trigger trg_courses_guard before insert or update on public.courses
  for each row execute function public.courses_guard();

-- ---------- RLS --------------------------------------------------------
alter table public.courses         enable row level security;
alter table public.lessons         enable row level security;
alter table public.quiz_keys       enable row level security;
alter table public.enrollments     enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.certificates    enable row level security;

drop policy if exists c_select on public.courses;
create policy c_select on public.courses for select to anon, authenticated
  using (status = 'published' or public.has_role(org_id, 'staff') or created_by = auth.uid());
drop policy if exists c_insert on public.courses;
create policy c_insert on public.courses for insert to authenticated
  with check (public.has_role(org_id, 'staff') and created_by = auth.uid());
drop policy if exists c_update on public.courses;
create policy c_update on public.courses for update to authenticated
  using (public.has_role(org_id, 'staff')) with check (public.has_role(org_id, 'staff'));
drop policy if exists c_delete on public.courses;
create policy c_delete on public.courses for delete to authenticated
  using (public.has_role(org_id, 'admin') and status <> 'published');

drop policy if exists l_select on public.lessons;
create policy l_select on public.lessons for select to anon, authenticated
  using (exists (select 1 from public.courses c where c.id = course_id
         and (c.status = 'published' or public.has_role(c.org_id, 'staff'))));
drop policy if exists l_write on public.lessons;
create policy l_write on public.lessons for all to authenticated
  using (public.has_role(public.course_org(course_id), 'staff'))
  with check (public.has_role(public.course_org(course_id), 'staff'));

drop policy if exists k_staff on public.quiz_keys;     -- learners get NO policy = no access
create policy k_staff on public.quiz_keys for all to authenticated
  using (exists (select 1 from public.lessons l where l.id = lesson_id and public.has_role(public.course_org(l.course_id), 'staff')))
  with check (exists (select 1 from public.lessons l where l.id = lesson_id and public.has_role(public.course_org(l.course_id), 'staff')));

drop policy if exists e_own on public.enrollments;
create policy e_own on public.enrollments for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid()
  and exists (select 1 from public.courses c where c.id = course_id and c.status = 'published'));
drop policy if exists p_own on public.lesson_progress;
create policy p_own on public.lesson_progress for select to authenticated using (user_id = auth.uid());
drop policy if exists cert_own on public.certificates;
create policy cert_own on public.certificates for select to authenticated using (user_id = auth.uid());

revoke all on public.courses, public.lessons, public.quiz_keys, public.enrollments, public.lesson_progress, public.certificates from anon;
grant select on public.courses, public.lessons to anon;
grant select, insert, update, delete on public.courses, public.lessons, public.quiz_keys, public.enrollments to authenticated;
grant select on public.lesson_progress, public.certificates to authenticated;

-- ---------- Grading & certificates (server-side only) -------------------
-- Returns per-question correctness AFTER submitting, never the key beforehand.
create or replace function public.submit_quiz(_lesson uuid, _answers int[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare k public.quiz_keys; n int; good int := 0; i int; res jsonb := '[]'::jsonb; sc int; ok boolean;
begin
  if auth.uid() is null then raise exception 'sign in required' using errcode = '42501'; end if;
  if not exists (select 1 from public.lessons l join public.courses c on c.id = l.course_id
                 where l.id = _lesson and c.status = 'published') then
    raise exception 'lesson not available' using errcode = '42501';
  end if;
  select * into k from public.quiz_keys where lesson_id = _lesson;
  if not found then raise exception 'no quiz for this lesson'; end if;
  n := jsonb_array_length(k.answers);
  if coalesce(array_length(_answers, 1), 0) <> n then raise exception 'expected % answers', n; end if;
  for i in 0 .. n - 1 loop
    if _answers[i + 1] = (k.answers ->> i)::int then good := good + 1; end if;
    res := res || jsonb_build_array(jsonb_build_object(
      'correct', _answers[i + 1] = (k.answers ->> i)::int,
      'answer', (k.answers ->> i)::int,
      'explanation', coalesce(k.explanations -> i, '""'::jsonb)));
  end loop;
  sc := case when n = 0 then 0 else round(100.0 * good / n) end; ok := sc >= 70;
  insert into public.lesson_progress (user_id, lesson_id, score, passed, attempts)
  values (auth.uid(), _lesson, sc, ok, 1)
  on conflict (user_id, lesson_id) do update
    set score = greatest(public.lesson_progress.score, excluded.score),
        passed = public.lesson_progress.passed or excluded.passed,
        attempts = public.lesson_progress.attempts + 1, updated_at = now();
  return jsonb_build_object('score', sc, 'passed', ok, 'results', res);
end $$;

create or replace function public.issue_certificate(_course uuid, _name text)
returns text language plpgsql security definer set search_path = public as $$
declare total int; done int; c text;
begin
  if auth.uid() is null then raise exception 'sign in required' using errcode = '42501'; end if;
  select code into c from public.certificates where course_id = _course and user_id = auth.uid();
  if c is not null then return c; end if;
  if not exists (select 1 from public.courses where id = _course and status = 'published') then raise exception 'course not available'; end if;
  select count(*) into total from public.lessons where course_id = _course;
  select count(*) into done from public.lesson_progress p join public.lessons l on l.id = p.lesson_id
    where l.course_id = _course and p.user_id = auth.uid() and p.passed;
  if total = 0 or done < total then raise exception 'complete and pass every lesson first' using errcode = '42501'; end if;
  c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  insert into public.certificates (code, course_id, user_id, holder_name) values (c, _course, auth.uid(), left(trim(_name), 80));
  return c;
end $$;

create or replace function public.verify_certificate(_code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('valid', true, 'holder', ce.holder_name, 'course', co.title, 'issued_at', ce.issued_at)
                   from public.certificates ce join public.courses co on co.id = ce.course_id
                   where ce.code = upper(trim(_code))), jsonb_build_object('valid', false));
$$;

revoke all on function public.submit_quiz(uuid, int[]), public.issue_certificate(uuid, text), public.verify_certificate(text), public.course_org(uuid) from public, anon;
grant execute on function public.submit_quiz(uuid, int[]), public.issue_certificate(uuid, text), public.course_org(uuid) to authenticated;
grant execute on function public.verify_certificate(text) to anon, authenticated;
