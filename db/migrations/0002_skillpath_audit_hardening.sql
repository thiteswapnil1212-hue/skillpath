-- SkillPath audit hardening 0002 (P0+P1 merged, 2026-12-31 audit).
-- MANUAL: run once in Neon SQL editor BEFORE deploying merged lane.
-- Preflight first (duplicate emails, cross-owner rows, score>total,
-- available_from>due_at): see diagnostics at bottom / P1 header queries
-- in git history of prepared lanes. Idempotent, one transaction: any
-- failure rolls back everything. RLS deliberately not enabled (owner
-- role bypass; app SQL scoping until role/policies verified on branch).
-- Adds: class_announcements, quiz_set_classes.owner_id, composite
-- owner FKs/uniques, cross-table owner triggers, checks, unique
-- lower(email), schema_migrations, prune helpers (unscheduled).

begin;

-- ---------------------------------------------------------- announcements
create table if not exists public.class_announcements (
  id uuid primary key,
  owner_id text not null,
  class_id uuid references public.classes(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists class_announcements_owner_idx
  on public.class_announcements(owner_id, created_at desc);
create index if not exists class_announcements_class_idx
  on public.class_announcements(class_id, created_at desc);

-- ------------------------------------------- quiz_set_classes owner column
alter table public.quiz_set_classes
  add column if not exists owner_id text;

update public.quiz_set_classes qc
set owner_id = qs.owner_id
from public.quiz_sets qs
where qs.id = qc.quiz_set_id
  and qc.owner_id is null;

-- Rows whose class belongs to a different teacher than the quiz set are
-- cross-owner targeting rows; they block the composite FK below on
-- purpose. See the diagnostic SELECTs at the bottom.

alter table public.quiz_set_classes
  alter column owner_id set not null;

-- ------------------------------------------------------- composite uniques
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'quiz_sets_id_owner_key') then
    alter table public.quiz_sets
      add constraint quiz_sets_id_owner_key unique (id, owner_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'teacher_documents_id_owner_key') then
    alter table public.teacher_documents
      add constraint teacher_documents_id_owner_key unique (id, owner_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'quiz_questions_id_owner_key') then
    alter table public.quiz_questions
      add constraint quiz_questions_id_owner_key unique (id, owner_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'classes_id_owner_key') then
    alter table public.classes
      add constraint classes_id_owner_key unique (id, owner_id);
  end if;
end $$;

-- ------------------------------------------------------------ composite FKs
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'quiz_questions_set_owner_fk') then
    alter table public.quiz_questions
      add constraint quiz_questions_set_owner_fk
      foreign key (quiz_set_id, owner_id)
      references public.quiz_sets(id, owner_id) on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'quiz_question_answers_question_owner_fk') then
    alter table public.quiz_question_answers
      add constraint quiz_question_answers_question_owner_fk
      foreign key (question_id, owner_id)
      references public.quiz_questions(id, owner_id) on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'teacher_document_chunks_document_owner_fk') then
    alter table public.teacher_document_chunks
      add constraint teacher_document_chunks_document_owner_fk
      foreign key (document_id, owner_id)
      references public.teacher_documents(id, owner_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'quiz_set_classes_set_owner_fk') then
    alter table public.quiz_set_classes
      add constraint quiz_set_classes_set_owner_fk
      foreign key (quiz_set_id, owner_id)
      references public.quiz_sets(id, owner_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'quiz_set_classes_class_owner_fk') then
    alter table public.quiz_set_classes
      add constraint quiz_set_classes_class_owner_fk
      foreign key (class_id, owner_id)
      references public.classes(id, owner_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'class_announcements_class_owner_fk') then
    alter table public.class_announcements
      add constraint class_announcements_class_owner_fk
      foreign key (class_id, owner_id)
      references public.classes(id, owner_id) on delete cascade;
  end if;
end $$;


-- ================= P1 hardening =================

-- ---------------------------------------------------------- versioning
create table if not exists public.schema_migrations (
  version text primary key,
  applied_at timestamptz not null default now()
);

-- ------------------------------------------- composite owner integrity
-- Unique (id, owner_id) targets so child rows can reference the pair and
-- a child can never point at another teacher's parent row.
create unique index if not exists teacher_documents_id_owner_uidx
  on public.teacher_documents(id, owner_id);
create unique index if not exists quiz_sets_id_owner_uidx
  on public.quiz_sets(id, owner_id);
create unique index if not exists quiz_questions_id_owner_uidx
  on public.quiz_questions(id, owner_id);
create unique index if not exists classes_id_owner_uidx
  on public.classes(id, owner_id);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'teacher_document_chunks_doc_owner_fk') then
    alter table public.teacher_document_chunks
      add constraint teacher_document_chunks_doc_owner_fk
      foreign key (document_id, owner_id)
      references public.teacher_documents(id, owner_id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'quiz_questions_set_owner_fk') then
    alter table public.quiz_questions
      add constraint quiz_questions_set_owner_fk
      foreign key (quiz_set_id, owner_id)
      references public.quiz_sets(id, owner_id) on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'quiz_question_answers_q_owner_fk') then
    alter table public.quiz_question_answers
      add constraint quiz_question_answers_q_owner_fk
      foreign key (question_id, owner_id)
      references public.quiz_questions(id, owner_id) on delete restrict;
  end if;
end $$;

-- Cross-table owner agreement that composite FKs cannot express.
create or replace function public.skillpath_p1_check_quiz_set_class_owner()
returns trigger language plpgsql as $$
begin
  if (select owner_id from public.quiz_sets where id = new.quiz_set_id)
     is distinct from
     (select owner_id from public.classes where id = new.class_id) then
    raise exception 'quiz set and class belong to different teachers';
  end if;
  return new;
end $$;
drop trigger if exists quiz_set_classes_p1_owner_check on public.quiz_set_classes;
create trigger quiz_set_classes_p1_owner_check
  before insert or update on public.quiz_set_classes
  for each row execute function public.skillpath_p1_check_quiz_set_class_owner();

create or replace function public.skillpath_p1_check_response_question()
returns trigger language plpgsql as $$
begin
  if not exists (
    select 1
    from public.quiz_attempts a
    join public.quiz_questions q on q.quiz_set_id = a.quiz_set_id
    where a.id = new.attempt_id and q.id = new.question_id
  ) then
    raise exception 'response question does not belong to the attempt quiz set';
  end if;
  return new;
end $$;
drop trigger if exists quiz_responses_p1_question_check on public.quiz_responses;
create trigger quiz_responses_p1_question_check
  before insert or update on public.quiz_responses
  for each row execute function public.skillpath_p1_check_response_question();

create or replace function public.skillpath_p1_check_question_source_owner()
returns trigger language plpgsql as $$
begin
  if new.source_document_id is not null and not exists (
    select 1 from public.teacher_documents d
    where d.id = new.source_document_id and d.owner_id = new.owner_id
  ) then
    raise exception 'source document belongs to a different teacher';
  end if;
  return new;
end $$;
drop trigger if exists quiz_questions_p1_source_owner_check on public.quiz_questions;
create trigger quiz_questions_p1_source_owner_check
  before insert or update on public.quiz_questions
  for each row execute function public.skillpath_p1_check_question_source_owner();

create or replace function public.skillpath_p1_check_event_topic()
returns trigger language plpgsql as $$
begin
  if new.quiz_set_id is not null and new.topic_id is not null and not exists (
    select 1 from public.quiz_sets s
    where s.id = new.quiz_set_id and s.topic_id = new.topic_id
  ) then
    raise exception 'learning event topic does not match its quiz set';
  end if;
  return new;
end $$;
drop trigger if exists student_learning_events_p1_topic_check on public.student_learning_events;
create trigger student_learning_events_p1_topic_check
  before insert or update on public.student_learning_events
  for each row execute function public.skillpath_p1_check_event_topic();

-- ------------------------------------------------------------ checks
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'quiz_attempts_p1_score_lte_total') then
    alter table public.quiz_attempts
      add constraint quiz_attempts_p1_score_lte_total check (score <= total);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'quiz_sets_p1_window_order') then
    alter table public.quiz_sets
      add constraint quiz_sets_p1_window_order
      check (available_from is null or due_at is null or available_from <= due_at);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'classes_p1_name_len') then
    alter table public.classes
      add constraint classes_p1_name_len check (char_length(name) between 1 and 120);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'classes_p1_invite_len') then
    alter table public.classes
      add constraint classes_p1_invite_len check (char_length(invite_code) between 9 and 20);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'quiz_sets_p1_title_len') then
    alter table public.quiz_sets
      add constraint quiz_sets_p1_title_len check (char_length(title) between 1 and 300);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'quiz_questions_p1_prompt_len') then
    alter table public.quiz_questions
      add constraint quiz_questions_p1_prompt_len check (char_length(prompt) between 1 and 10000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'quiz_responses_p1_response_len') then
    alter table public.quiz_responses
      add constraint quiz_responses_p1_response_len check (char_length(response) <= 2000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'student_profiles_p1_email_len') then
    alter table public.student_profiles
      add constraint student_profiles_p1_email_len check (char_length(email) between 3 and 320);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'student_learning_events_p1_metadata_size') then
    alter table public.student_learning_events
      add constraint student_learning_events_p1_metadata_size
      check (pg_column_size(metadata) <= 4096);
  end if;
end $$;

-- One profile per email (case-insensitive). Fails if duplicates exist;
-- resolve them with the preflight query above first.
create unique index if not exists student_profiles_email_lower_uidx
  on public.student_profiles(lower(email));

-- ---------------------------------------------------------- retention
-- Prune helpers. Nothing is scheduled automatically: run manually or
-- from a scheduled job after reviewing the counts they return.
create or replace function public.skillpath_p1_prune_mastery_snapshots(keep_days integer default 180)
returns bigint language plpgsql as $$
declare removed bigint;
begin
  delete from public.mastery_snapshots
  where recorded_at < now() - make_interval(days => keep_days);
  get diagnostics removed = row_count;
  return removed;
end $$;

create or replace function public.skillpath_p1_prune_failed_documents(keep_days integer default 30)
returns bigint language plpgsql as $$
declare removed bigint;
begin
  delete from public.teacher_documents
  where status = 'failed'
    and created_at < now() - make_interval(days => keep_days);
  get diagnostics removed = row_count;
  return removed;
end $$;

create or replace function public.skillpath_p1_prune_old_chunks(keep_days integer default 365)
returns bigint language plpgsql as $$
declare removed bigint;
begin
  delete from public.teacher_document_chunks c
  where c.created_at < now() - make_interval(days => keep_days)
    and not exists (
      select 1 from public.quiz_questions q
      where q.source_document_id = c.document_id
    );
  get diagnostics removed = row_count;
  return removed;
end $$;

insert into public.schema_migrations (version)
values ('0002_skillpath_audit_hardening')
on conflict (version) do nothing;

commit;
