-- Un étudiant ne lit plus ses attributions de votation tant qu'elles ne sont pas publiées.
-- Avant : la politique « Students can view their own results » donnait accès à toutes
-- ses lignes (assigned, draft…), donc au résultat du tirage avant validation par l'admin.
-- Après : seules les lignes publiées, ou celles dont le résultat est déjà saisi
-- (réussi, échec, arrêt), restent lisibles. Les admins ne sont pas concernés.
-- À appliquer en prod seulement sur demande explicite.

drop policy if exists "Students can view their own results" on public.student_result_vote;

drop policy if exists "Student can select own evaluated" on public.student_result_vote;
create policy "Student can select own evaluated" on public.student_result_vote
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and (
      coalesce(pfp_validee, false)
      or coalesce(pfp_echec, false)
      or coalesce(pfp_arret, false)
    )
  );
