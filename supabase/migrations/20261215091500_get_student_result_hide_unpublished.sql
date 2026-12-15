-- get_student_result : un étudiant ne lit plus son attribution de votation tant
-- qu'elle n'est pas publiée (ou que le stage n'est pas déjà évalué).
-- Complète 20261215080000_student_result_vote_hide_unpublished.sql : cette fonction
-- est SECURITY DEFINER et contournait donc la policy RLS. Le service_role et les
-- comptes privilégiés (admins) gardent l'accès complet. Aucune donnée modifiée,
-- droits d'exécution inchangés (create or replace).

create or replace function public.get_student_result(p_user_id uuid, p_pfp_type text, p_year text)
returns public.student_result_vote
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  result public.student_result_vote;
  full_access boolean;
begin
  full_access := coalesce((select auth.jwt() ->> 'role'), '') = 'service_role'
    or coalesce((select public.app_is_privileged()), false);

  if not full_access
     and ((select auth.uid()) is null or (select auth.uid()) <> p_user_id) then
    raise exception 'Insufficient privileges';
  end if;

  select * into result from public.student_result_vote vote
  where vote.user_id = p_user_id and vote.pfp_type = p_pfp_type and vote.year = p_year
    and (
      full_access
      or vote.status = 'published'
      or coalesce(vote.pfp_validee, false)
      or coalesce(vote.pfp_echec, false)
      or coalesce(vote.pfp_arret, false)
    );
  return result;
end;
$$;
