# My Learn combined-role database compatibility check

## Purpose

The website registration flow supports three choices: student, instructor, and student + teacher. The combined choice stores both capabilities in Supabase Auth user metadata:

- `my_learn_roles: ["student", "instructor"]`
- `account_type: "instructor"` for compatibility with the existing instructor onboarding flow.

The application can then expose learner and teacher interfaces together. This metadata does **not** grant database access by itself. Supabase Row Level Security (RLS) and Storage policies must independently permit the correct actions.

## Safety rule

Do not change the live `profiles` table, existing role values, RLS policies, course ownership, enrollments, or payment records until the inspection queries below have been reviewed. Do not run broad policy replacement or disable RLS.

## Step 1 — inspect the current profile role definition

Run this read-only query in Supabase SQL Editor:

```sql
select
  column_name,
  data_type,
  column_default,
  is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'profiles'
order by ordinal_position;
```

Then inspect check constraints:

```sql
select
  con.conname as constraint_name,
  pg_get_constraintdef(con.oid) as definition
from pg_constraint con
join pg_class rel on rel.oid = con.conrelid
join pg_namespace ns on ns.oid = rel.relnamespace
where ns.nspname = 'public'
  and rel.relname = 'profiles'
  and con.contype = 'c';
```

## Step 2 — inspect all policies relevant to accounts and teaching

```sql
select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname in ('public', 'storage')
  and tablename in (
    'profiles',
    'courses',
    'lessons',
    'course_categories',
    'course_reviews',
    'certificates',
    'objects'
  )
order by schemaname, tablename, policyname;
```

## Step 3 — inspect the profile creation trigger

```sql
select
  trigger_name,
  event_manipulation,
  action_statement
from information_schema.triggers
where event_object_schema = 'auth'
  and event_object_table = 'users';
```

Inspect the profile-creation function without changing it:

```sql
select
  p.proname,
  pg_get_functiondef(p.oid) as definition
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'handle_new_user';
```

## Intended permission model

| Account choice | Learner actions | Teacher actions |
| --- | --- | --- |
| Student | Yes | No |
| Instructor | No by default | Yes |
| Student + Teacher | Yes | Yes |

A combined account should not need two accounts or duplicate profile rows. Prefer a dedicated, constrained capability model or a carefully reviewed role-claims approach compatible with the current schema. Keep course ownership tied to the authenticated instructor/user ID. Keep payment verification server-side.

## Required validation before rollout

1. Existing student can still browse/enrol in courses and save progress.
2. Existing instructor can still create/edit their own courses and lessons.
3. Combined account can do both.
4. Combined account cannot edit another teacher's course or read another user's private uploads.
5. Unpublished courses remain private.
6. Paystack verification and payment records are unchanged.
7. RLS remains enabled for every affected table and Storage object.

## Important current limitation

The frontend registration flow stores both role capabilities in Auth metadata, and the UI recognises the combined choice. This is not a substitute for RLS permission changes. Do not announce combined accounts as production-ready until the read-only inspection above is reviewed and the permission tests pass.
