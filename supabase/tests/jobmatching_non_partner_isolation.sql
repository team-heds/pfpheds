\set ON_ERROR_STOP on

-- Vérifie les fiches « non partenaire » du jobmatching : créées à la publication d'une offre
-- hors liste (pas au dépôt, pas au refus), sans doublon, gardées quand l'offre disparaît,
-- réservées en écriture à l'administration, et jamais ajoutées à public.institutions.
-- Tout est annulé à la fin (rollback).

begin;

select set_config('heds_test.np_admin_uid',
  (select id::text from auth.users order by created_at, id limit 1), true);
select set_config('heds_test.np_student_uid',
  (select id::text from auth.users order by created_at, id offset 1 limit 1), true);
select set_config('heds_test.np_partner_id', gen_random_uuid()::text, true);
select set_config('heds_test.np_deadline',
  ((now() at time zone 'Europe/Zurich')::date + 30)::text, true);

do $setup$
begin
  if coalesce(current_setting('heds_test.np_student_uid'), '') = '' then
    raise exception 'Non-partner test requires two auth users';
  end if;
  insert into public.user_track_roles (user_id, track_id, role, is_active)
  values (current_setting('heds_test.np_admin_uid')::uuid, 'PHY', 'ADMIN', true)
  on conflict (user_id, track_id, role) do update set is_active = true;
  update public.user_track_roles set is_active = false
  where user_id = current_setting('heds_test.np_student_uid')::uuid
    and role in ('SUPER_ADMIN', 'ADMIN', 'SECRETARIAT', 'RF', 'RM');
  update public.user_profiles set role = 'student', permissions = '{}'::jsonb
  where user_id = current_setting('heds_test.np_student_uid')::uuid;
  insert into public.institutions ("InstitutionId", "Name", "Locality", "Canton")
  values (current_setting('heds_test.np_partner_id'), 'Clinique Partenaire des Essais', 'Sion', 'VS');
end
$setup$;

select set_config('heds_test.np_institutions_before',
  (select count(*)::text from public.institutions), true);

-- Visiteur : dépôt d'une offre hors liste ; aucune fiche avant validation.
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.headers', '{"x-forwarded-for": "198.51.100.21"}', true);

do $visitor$
declare
  v_refused boolean;
begin
  perform public.submit_jobmatching_offer(jsonb_build_object(
    'institution_name', 'Cabinet Évolution des Tests', 'canton', 'VS', 'locality', 'Martigny',
    'title', 'Physio 60 % hors liste', 'offer_type', 'emploi', 'domain', 'ambulatoire',
    'deadline', current_setting('heds_test.np_deadline'),
    'contact_name', 'Kim Exemple', 'contact_email', 'kim@example.invalid', 'application_mode', 'email'
  ));
  perform public.submit_jobmatching_offer(jsonb_build_object(
    'institution_name', 'Cabinet Refusé des Tests', 'canton', 'VD', 'locality', 'Nyon',
    'title', 'Offre qui sera refusée', 'offer_type', 'emploi', 'domain', 'ambulatoire',
    'deadline', current_setting('heds_test.np_deadline'),
    'contact_name', 'Kim Exemple', 'contact_email', 'kim@example.invalid', 'application_mode', 'email'
  ));
  -- Même nom écrit autrement (casse, accents, ponctuation).
  perform public.submit_jobmatching_offer(jsonb_build_object(
    'institution_name', '  CABINET evolution des tests! ', 'canton', 'VS', 'locality', 'Martigny',
    'title', 'Deuxième offre', 'offer_type', 'remplacement', 'domain', 'ambulatoire',
    'deadline', current_setting('heds_test.np_deadline'),
    'contact_name', 'Kim Exemple', 'contact_email', 'kim@example.invalid', 'application_mode', 'email'
  ));
  if exists (select 1 from public.jobmatching_institution_choices() c where c.name like '%des Tests') then
    raise exception 'An offer waiting for review must not create a non-partner record';
  end if;

  v_refused := false;
  begin
    perform 1 from public.jobmatching_institutions;
  exception when insufficient_privilege then
    v_refused := true;
  end;
  if not v_refused then
    raise exception 'Visitors must not read the non-partner table';
  end if;
end
$visitor$;

-- Étudiant : lecture possible, écriture et recherche de doublons refusées.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('heds_test.np_student_uid'), true);

do $student$
declare
  v_refused boolean;
begin
  v_refused := false;
  begin
    insert into public.jobmatching_institutions (name) values ('Fiche pirate des Tests');
  exception when insufficient_privilege then
    v_refused := true;
  end;
  if not v_refused then
    raise exception 'A student must not create a non-partner record';
  end if;

  v_refused := false;
  begin
    perform * from public.jobmatching_similar_institutions('Cabinet');
  exception when insufficient_privilege then
    v_refused := true;
  end;
  if not v_refused then
    raise exception 'A student must not search for duplicates';
  end if;

  v_refused := false;
  begin
    update public.jobmatching_offers set status = 'published' where institution_name like '%des Tests';
    if found then
      raise exception 'A student must not publish an offer';
    end if;
    v_refused := true;
  exception when insufficient_privilege then
    v_refused := true;
  end;
end
$student$;

-- Administration : refus sans fiche, publication avec fiche, pas de doublon.
select set_config('request.jwt.claim.sub', current_setting('heds_test.np_admin_uid'), true);

do $admin$
declare
  v_external uuid;
  v_again uuid;
  v_count integer;
begin
  update public.jobmatching_offers set status = 'rejected'
  where institution_name = 'Cabinet Refusé des Tests';
  if exists (select 1 from public.jobmatching_institutions where name = 'Cabinet Refusé des Tests') then
    raise exception 'A rejected offer must not create a non-partner record';
  end if;

  update public.jobmatching_offers set status = 'published'
  where institution_name = 'Cabinet Évolution des Tests'
  returning external_institution_id into v_external;
  if v_external is null then
    raise exception 'Publishing an offer outside the list must create its non-partner record';
  end if;
  if not exists (
    select 1 from public.jobmatching_institutions
    where id = v_external and locality = 'Martigny' and canton = 'VS' and created_by = current_setting('heds_test.np_admin_uid')::uuid
  ) then
    raise exception 'The non-partner record must keep the name, place and author';
  end if;

  -- Noms proches signalés, sans accents ni casse.
  if not exists (
    select 1 from public.jobmatching_similar_institutions('CABINET evolution des tests')
    where kind = 'external' and id = v_external::text
  ) then
    raise exception 'Close names must be reported to the administration';
  end if;

  -- Même nom écrit autrement : même fiche.
  update public.jobmatching_offers set status = 'published'
  where title = 'Deuxième offre'
  returning external_institution_id into v_again;
  if v_again is distinct from v_external then
    raise exception 'The same name must reuse the existing non-partner record';
  end if;
  select count(*) into v_count from public.jobmatching_institutions
  where name_key = public.jobmatching_name_key('Cabinet Évolution des Tests');
  if v_count <> 1 then
    raise exception 'Duplicate non-partner records must not exist';
  end if;

  -- Une offre ne peut pas viser une institution partenaire et une fiche à la fois.
  begin
    update public.jobmatching_offers
    set institution_id = current_setting('heds_test.np_partner_id')
    where external_institution_id = v_external;
    if found then
      raise exception 'An offer must not point to a partner and a non-partner record';
    end if;
  exception when check_violation then
    null;
  end;

  -- L'administration corrige la fiche.
  update public.jobmatching_institutions set website = 'https://example.invalid' where id = v_external;
  if not found then
    raise exception 'The administration must be able to correct a non-partner record';
  end if;

  perform set_config('heds_test.np_external_id', v_external::text, true);
end
$admin$;

-- Visiteur : la fiche validée est proposée dans le formulaire et peut être choisie.
reset role;
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.headers', '{"x-forwarded-for": "198.51.100.22"}', true);

do $returning$
begin
  if not exists (
    select 1 from public.jobmatching_institution_choices() c
    where c.id = current_setting('heds_test.np_external_id') and c.is_partner = false
      and c.name = 'Cabinet Évolution des Tests' and c.locality = 'Martigny'
  ) then
    raise exception 'A validated non-partner record must be offered in the form';
  end if;

  perform public.submit_jobmatching_offer(jsonb_build_object(
    'external_institution_id', current_setting('heds_test.np_external_id'), 'institution_name', 'Nom falsifié',
    'title', 'Offre de l''an prochain', 'offer_type', 'job_ete', 'domain', 'ambulatoire',
    'deadline', current_setting('heds_test.np_deadline'),
    'contact_name', 'Kim Exemple', 'contact_email', 'kim@example.invalid', 'application_mode', 'email'
  ));

  if not exists (
    select 1 from public.jobmatching_open_offers() o
    where o.external_institution_id = current_setting('heds_test.np_external_id')::uuid and o.is_partner = false
  ) then
    raise exception 'Published offers must point to their non-partner record';
  end if;
end
$returning$;

reset role;

do $checks$
begin
  if not exists (
    select 1 from public.jobmatching_offers
    where title = 'Offre de l''an prochain'
      and external_institution_id = current_setting('heds_test.np_external_id')::uuid
      and institution_name = 'Cabinet Évolution des Tests' and status = 'pending' and not is_partner
  ) then
    raise exception 'An offer for a non-partner record must take its name from the record';
  end if;

  -- La fiche reste quand ses offres sont effacées.
  delete from public.jobmatching_offers where external_institution_id = current_setting('heds_test.np_external_id')::uuid;
  if not exists (select 1 from public.jobmatching_institutions where id = current_setting('heds_test.np_external_id')::uuid) then
    raise exception 'A non-partner record must stay when its offers are erased';
  end if;

  if (select count(*) from public.institutions)::text <> current_setting('heds_test.np_institutions_before') then
    raise exception 'public.institutions must not receive any row';
  end if;
end
$checks$;

-- L'administration supprime une fiche.
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('heds_test.np_admin_uid'), true);
do $admin_delete$
begin
  delete from public.jobmatching_institutions where id = current_setting('heds_test.np_external_id')::uuid;
  if not found then
    raise exception 'The administration must be able to delete a non-partner record';
  end if;
end
$admin_delete$;

reset role;
rollback;
