-- Ticket 669 : correspondance permanente « variante de nom du planning » -> profil enseignant.
create table if not exists public.planning_teacher_corrections (
  id bigint generated always as identity primary key,
  raw_variant text not null,
  raw_variant_key text generated always as (lower(trim(raw_variant))) stored,
  user_id uuid not null references public.user_profiles(user_id) on delete cascade,
  confidence text not null check (confidence in ('high', 'medium', 'low', 'ambiguous')),
  validated_by text,
  validated_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  constraint planning_teacher_corrections_raw_variant_key_unique unique (raw_variant_key)
);

create index if not exists planning_teacher_corrections_user_id_idx
  on public.planning_teacher_corrections (user_id);

alter table public.planning_teacher_corrections enable row level security;

revoke all on table public.planning_teacher_corrections from anon, authenticated;
grant select, insert, update, delete on table public.planning_teacher_corrections to authenticated;
grant all on table public.planning_teacher_corrections to service_role;

drop policy if exists "planning_teacher_corrections_privileged" on public.planning_teacher_corrections;
create policy "planning_teacher_corrections_privileged"
  on public.planning_teacher_corrections
  for all
  to authenticated
  using ((select public.app_is_privileged()))
  with check ((select public.app_is_privileged()));

comment on table public.planning_teacher_corrections is
  'Ticket 669 : variante de nom du planning -> profil enseignant. Seules les lignes avec validated_at sont utilisées.';

notify pgrst, 'reload schema';
