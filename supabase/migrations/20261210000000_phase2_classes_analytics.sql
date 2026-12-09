-- Phase 2: classes, rosters, class-targeted assignments, mastery snapshots,
-- and mission / viva learning events.
--
-- Apply in Supabase (SQL editor or `supabase db push`). This file only
-- defines the schema; nothing here runs against a live database by itself.
-- The app keeps working without this migration, but classes, mastery
-- timelines and mission events need it to persist.

-- ---------------------------------------------------------------- classes
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.class_members (
  class_id uuid not null references public.classes(id) on delete cascade,
  learner_id uuid not null references auth.users(id) on delete cascade,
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
  learner_id uuid not null references auth.users(id) on delete cascade,
  concept_id text not null,
  probability numeric not null check (probability >= 0 and probability <= 1),
  recorded_at timestamptz not null default now()
);

create index if not exists mastery_snapshots_learner_time_idx
  on public.mastery_snapshots(learner_id, recorded_at desc);

alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.quiz_set_classes enable row level security;
alter table public.mastery_snapshots enable row level security;

grant select, insert, update, delete on public.classes to authenticated;
grant select, insert, delete on public.class_members to authenticated;
grant select, insert, delete on public.quiz_set_classes to authenticated;
grant select, insert on public.mastery_snapshots to authenticated;

create policy "Teachers own classes" on public.classes
  for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "Members read their classes" on public.classes
  for select to authenticated
  using (exists (select 1 from public.class_members cm where cm.class_id = classes.id and cm.learner_id = auth.uid()));

create policy "Teachers manage class members" on public.class_members
  for all to authenticated
  using (exists (select 1 from public.classes c where c.id = class_members.class_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from public.classes c where c.id = class_members.class_id and c.owner_id = auth.uid()));

create policy "Learners read their memberships" on public.class_members
  for select to authenticated using (learner_id = auth.uid());

create policy "Teachers manage quiz set classes" on public.quiz_set_classes
  for all to authenticated
  using (exists (select 1 from public.quiz_sets qs where qs.id = quiz_set_classes.quiz_set_id and qs.owner_id = auth.uid()))
  with check (exists (select 1 from public.quiz_sets qs where qs.id = quiz_set_classes.quiz_set_id and qs.owner_id = auth.uid()));

create policy "Members read quiz set classes" on public.quiz_set_classes
  for select to authenticated
  using (exists (select 1 from public.class_members cm where cm.class_id = quiz_set_classes.class_id and cm.learner_id = auth.uid()));

create policy "Learners manage their mastery snapshots" on public.mastery_snapshots
  for all to authenticated
  using (learner_id = auth.uid()) with check (learner_id = auth.uid());

create policy "Teachers read snapshots for their learners" on public.mastery_snapshots
  for select to authenticated using (
    exists (
      select 1 from public.class_members cm
      join public.classes c on c.id = cm.class_id
      where cm.learner_id = mastery_snapshots.learner_id and c.owner_id = auth.uid()
    )
    or exists (
      select 1 from public.quiz_attempts attempt
      join public.quiz_sets quiz on quiz.id = attempt.quiz_set_id
      where attempt.learner_id = mastery_snapshots.learner_id and quiz.owner_id = auth.uid()
    )
  );

-- ------------------------------------------------- mission / viva events
-- Mission and viva events have no quiz set, so the quiz/topic columns must
-- accept null for those event types only.
alter table public.student_learning_events alter column quiz_set_id drop not null;
alter table public.student_learning_events alter column topic_id drop not null;

alter table public.student_learning_events
  drop constraint if exists student_learning_events_event_type_check;
alter table public.student_learning_events
  add constraint student_learning_events_event_type_check
  check (event_type in ('topic_opened', 'diagnostic_completed', 'explanation_viewed', 'concept_revisited', 'practice_completed', 'topic_completed', 'mission_started', 'mission_submitted', 'viva_completed'));

drop policy if exists "Students create their learning events" on public.student_learning_events;
create policy "Students create their learning events" on public.student_learning_events
  for insert to authenticated with check (
    learner_id = auth.uid()
    and (
      (quiz_set_id is null and event_type in ('mission_started', 'mission_submitted', 'viva_completed'))
      or exists (
        select 1 from public.quiz_sets quiz
        where quiz.id = quiz_set_id
          and quiz.topic_id = student_learning_events.topic_id
          and quiz.status = 'published'
      )
    )
  );

-- ------------------------------------------- class-targeted assignments
-- An assignment with no class rows stays visible to every student
-- (today's behaviour). Once it is targeted at one or more classes, only
-- members of those classes can read it or attempt it.
drop policy if exists "Students read available quiz sets" on public.quiz_sets;
create policy "Students read available quiz sets" on public.quiz_sets
  for select to authenticated using (
    status = 'published'
    and (available_from is null or available_from <= now())
    and (due_at is null or due_at >= now())
    and (
      not exists (select 1 from public.quiz_set_classes qc where qc.quiz_set_id = quiz_sets.id)
      or exists (
        select 1 from public.quiz_set_classes qc
        join public.class_members cm on cm.class_id = qc.class_id
        where qc.quiz_set_id = quiz_sets.id and cm.learner_id = auth.uid()
      )
    )
  );

drop policy if exists "Students read published questions" on public.quiz_questions;
create policy "Students read published questions" on public.quiz_questions
  for select to authenticated using (
    review_status = 'published'
    and exists (
      select 1 from public.quiz_sets set where set.id = quiz_set_id
        and set.status = 'published'
        and (set.available_from is null or set.available_from <= now())
        and (set.due_at is null or set.due_at >= now())
        and (
          not exists (select 1 from public.quiz_set_classes qc where qc.quiz_set_id = set.id)
          or exists (
            select 1 from public.quiz_set_classes qc
            join public.class_members cm on cm.class_id = qc.class_id
            where qc.quiz_set_id = set.id and cm.learner_id = auth.uid()
          )
        )
    )
  );

drop policy if exists "Learners create their attempts" on public.quiz_attempts;
create policy "Learners create their attempts" on public.quiz_attempts
  for insert to authenticated with check (
    learner_id = auth.uid()
    and exists (
      select 1 from public.quiz_sets set where set.id = quiz_set_id
        and set.status = 'published'
        and (
          not exists (select 1 from public.quiz_set_classes qc where qc.quiz_set_id = set.id)
          or exists (
            select 1 from public.quiz_set_classes qc
            join public.class_members cm on cm.class_id = qc.class_id
            where qc.quiz_set_id = set.id and cm.learner_id = auth.uid()
          )
        )
    )
  );
