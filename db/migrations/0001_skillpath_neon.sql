-- SkillPath on Neon: final-state port of the eight former Supabase
-- migrations (learner mastery, viva attempts, grounded quizzes, visual
-- explanations, student learning workflow, phase-2 classes/analytics).
--
-- Run this once in the Neon SQL editor (or psql) against the production
-- database, AFTER enabling Neon Auth (Managed Better Auth) on the project.
-- Identity lives in Neon Auth; there is deliberately NO foreign key to
-- neon_auth."user" — owner/learner/profile ids are plain text holding the
-- Neon Auth user id, and every query in the app is scoped server-side by
-- the verified session user id with bound parameters. The old row-level
-- security policies are re-expressed as SQL predicates in the app code
-- (owner-only, published + window + class-targeting visibility, attempts
-- own / teacher-own, answer keys never student-readable).
--
-- Demo identities never write rows here. Anonymous (cookie) learner ids
-- are UUIDs; signed-in ids are Neon Auth user ids. Both fit text columns.

-- ---------------------------------------------------------- learner state
create table if not exists public.learner_mastery (
  learner_id text primary key,
  mastery jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.learner_viva_attempts (
  learner_id text not null,
  mission_id text not null,
  counted_at timestamptz not null default now(),
  primary key (learner_id, mission_id)
);

-- -------------------------------------------------------- teacher content
create table if not exists public.teacher_documents (
  id uuid primary key,
  owner_id text not null,
  name text not null,
  mime_type text not null,
  status text not null check (status in ('processing', 'ready', 'failed')),
  failure_reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.teacher_document_chunks (
  id text primary key,
  document_id uuid not null references public.teacher_documents(id) on delete cascade,
  owner_id text not null,
  content text not null,
  page_number integer,
  topic text,
  concepts jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.quiz_sets (
  id uuid primary key,
  owner_id text not null,
  title text not null,
  subject text not null,
  topic text not null,
  instructions text not null default '',
  status text not null check (status in ('draft', 'reviewed', 'published', 'archived')),
  available_from timestamptz,
  due_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  topic_id uuid not null,
  learning_stage text not null default 'diagnostic'
    check (learning_stage in ('diagnostic', 'practice')),
  visual_explanation jsonb
);

create table if not exists public.quiz_questions (
  id text primary key,
  quiz_set_id uuid not null references public.quiz_sets(id) on delete restrict,
  owner_id text not null,
  question_type text not null check (question_type in ('mcq', 'short-answer')),
  prompt text not null,
  options jsonb,
  explanation text not null,
  subject text not null,
  topic text not null,
  concept_id text,
  difficulty text not null check (difficulty in ('foundation', 'intermediate', 'advanced')),
  source_document_id uuid references public.teacher_documents(id) on delete set null,
  source_document_name text not null,
  source_page integer,
  source_excerpt text not null,
  generation_status text not null check (generation_status in ('grounded', 'needs-review')),
  review_status text not null check (review_status in ('draft', 'reviewed', 'published')),
  updated_at timestamptz not null default now()
);

-- Answer keys: server-only. No student-facing query selects this table;
-- grading reads it on the server after the visibility predicate passes.
create table if not exists public.quiz_question_answers (
  question_id text primary key references public.quiz_questions(id) on delete restrict,
  owner_id text not null,
  correct_answer text not null
);

create table if not exists public.quiz_attempts (
  id uuid primary key,
  quiz_set_id uuid not null references public.quiz_sets(id) on delete restrict,
  learner_id text not null,
  submitted_at timestamptz not null default now(),
  score integer not null check (score >= 0),
  total integer not null check (total > 0),
  learning_stage text not null default 'diagnostic'
    check (learning_stage in ('diagnostic', 'practice')),
  unique (id, learner_id)
);

create table if not exists public.quiz_responses (
  attempt_id uuid not null references public.quiz_attempts(id) on delete cascade,
  question_id text not null references public.quiz_questions(id) on delete restrict,
  response text not null,
  is_correct boolean not null,
  topic text not null,
  difficulty text not null,
  concept_id text,
  primary key (attempt_id, question_id)
);

-- ------------------------------------------------------- student workflow
-- One row per signed-in account. `role` is the granted workspace role and
-- is only ever changed by an admin SQL update (see docs/SETUP.md);
-- `requested_role` records what the user asked for at signup.
create table if not exists public.student_profiles (
  id text primary key,
  email text not null,
  role text not null default 'student' check (role in ('student', 'teacher')),
  requested_role text check (requested_role in ('student', 'teacher')),
  granted_at timestamptz,
  granted_by text,
  created_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now()
);

create table if not exists public.student_learning_events (
  id uuid primary key,
  learner_id text not null,
  quiz_set_id uuid references public.quiz_sets(id) on delete cascade,
  topic_id uuid,
  event_type text not null check (event_type in ('topic_opened', 'diagnostic_completed', 'explanation_viewed', 'concept_revisited', 'practice_completed', 'topic_completed', 'mission_started', 'mission_submitted', 'viva_completed')),
  concept_id text,
  occurred_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

-- ---------------------------------------------------------------- classes
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null,
  name text not null,
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.class_members (
  class_id uuid not null references public.classes(id) on delete cascade,
  learner_id text not null,
  joined_at timestamptz not null default now(),
  primary key (class_id, learner_id)
);

create table if not exists public.quiz_set_classes (
  quiz_set_id uuid not null references public.quiz_sets(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  primary key (quiz_set_id, class_id)
);

create table if not exists public.mastery_snapshots (
  id uuid primary key default gen_random_uuid(),
  learner_id text not null,
  concept_id text not null,
  probability numeric not null check (probability >= 0 and probability <= 1),
  recorded_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- indexes
create index if not exists quiz_sets_owner_idx
  on public.quiz_sets(owner_id, created_at desc);
create index if not exists quiz_sets_topic_stage_idx
  on public.quiz_sets(topic_id, learning_stage, status);
create index if not exists teacher_documents_owner_idx
  on public.teacher_documents(owner_id, created_at desc);
create index if not exists teacher_document_chunks_document_idx
  on public.teacher_document_chunks(document_id);
create index if not exists quiz_questions_quiz_set_idx
  on public.quiz_questions(quiz_set_id);
create index if not exists quiz_attempts_learner_idx
  on public.quiz_attempts(learner_id, submitted_at desc);
create index if not exists quiz_attempts_quiz_set_idx
  on public.quiz_attempts(quiz_set_id, submitted_at desc);
create index if not exists student_learning_events_learner_time_idx
  on public.student_learning_events(learner_id, occurred_at desc);
create index if not exists student_learning_events_quiz_set_idx
  on public.student_learning_events(quiz_set_id, occurred_at desc);
create index if not exists classes_owner_idx
  on public.classes(owner_id, created_at desc);
create index if not exists class_members_learner_idx
  on public.class_members(learner_id, joined_at desc);
create index if not exists quiz_set_classes_class_idx
  on public.quiz_set_classes(class_id);
create index if not exists mastery_snapshots_learner_time_idx
  on public.mastery_snapshots(learner_id, recorded_at desc);

comment on table public.teacher_document_chunks is 'Private extracted chunks; original uploaded binaries are not retained by the initial workflow.';
comment on column public.quiz_sets.visual_explanation is 'Validated, source-grounded visual guide generated from the teacher material and safe to show with the published assignment.';
comment on column public.student_profiles.role is 'Granted workspace role. Changed only by admin SQL (docs/SETUP.md), never by the app user.';
