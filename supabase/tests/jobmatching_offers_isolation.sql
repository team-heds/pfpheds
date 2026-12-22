\set ON_ERROR_STOP on

-- Vérifie le jobmatching : dépôt public d'une offre, validation par l'administration,
-- visibilité publique jusqu'à la date limite, candidatures et favoris des étudiants.
-- Tout est annulé à la fin (rollback).

begin;

select set_config('heds_test.jm_admin_uid',
  (select id::text from auth.users order by created_at, id limit 1), true);
select set_config('heds_test.jm_student_uid',
  (select id::text from auth.users order by created_at, id offset 1 limit 1), true);
select set_config('heds_test.jm_institution_id', gen_random_uuid()::text, true);
select set_config('heds_test.jm_hidden_id', gen_random_uuid()::text, true);

do $setup$
begin
  if coalesce(current_setting('heds_test.jm_student_uid'), '') = '' then
    raise exception 'Jobmatching test requires two auth users';
  end if;
  insert into public.user_track_roles (user_id, track_id, role, is_active)
  values (current_setting('heds_test.jm_admin_uid')::uuid, 'PHYSIO', 'ADMIN', true)
  on conflict (user_id, track_id, role) do update set is_active = true;
  update public.user_track_roles set is_active = false
  where user_id = current_setting('heds_test.jm_student_uid')::uuid
    and role in ('SUPER_ADMIN', 'ADMIN', 'SECRETARIAT', 'RF', 'RM');
  update public.user_profiles set role = 'student', permissions = '{}'::jsonb
  where user_id = current_setting('heds_test.jm_student_uid')::uuid;

  insert into public.institutions ("InstitutionId", "Name", "Locality", "Canton", "MailChef")
  values (current_setting('heds_test.jm_institution_id'), 'Clinique des Tests', 'Sion', 'VS', 'chef@example.invalid');
  insert into public.institutions ("InstitutionId", "Name", "Locality", "Canton", is_hidden)
  values (current_setting('heds_test.jm_hidden_id'), 'Institution masquée des Tests', 'Sion', 'VS', true);
end
$setup$;

-- Visiteur sans compte.
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.headers', '{"x-forwarded-for": "198.51.100.7"}', true);

do $visitor$
declare
  v_refused boolean;
  v_row record;
  v_deadline text := ((now() at time zone 'Europe/Zurich')::date + 30)::text;
begin
  -- Liste des partenaires : nom et lieu, sans les coordonnées du chef ni les institutions masquées.
  select * into v_row from public.jobmatching_partner_institutions() p
  where p.id = current_setting('heds_test.jm_institution_id');
  if v_row.name <> 'Clinique des Tests' or v_row.canton <> 'VS' then
    raise exception 'The partner list must expose the partner name and place';
  end if;
  if exists (select 1 from public.jobmatching_partner_institutions() p where p.id = current_setting('heds_test.jm_hidden_id')) then
    raise exception 'Hidden institutions must not be offered';
  end if;

  -- Partenaire : le nom vient de la table, même si le formulaire en envoie un autre.
  if not public.submit_jobmatching_offer(jsonb_build_object(
    'institution_id', current_setting('heds_test.jm_institution_id'), 'institution_name', 'Nom falsifié',
    'title', '  Physiothérapeute 80 %  ', 'offer_type', 'emploi', 'domain', 'musculo',
    'workload', '80 %', 'deadline', v_deadline,
    'contact_name', 'Alex Exemple', 'contact_email', '  Alex@Example.INVALID ', 'application_mode', 'plateforme'
  )) then
    raise exception 'A valid partner offer must be accepted';
  end if;

  -- Institution hors liste.
  perform public.submit_jobmatching_offer(jsonb_build_object(
    'institution_name', 'Cabinet Indépendant des Tests', 'canton', 'vd', 'locality', 'Lausanne',
    'title', 'Remplacement été', 'offer_type', 'remplacement', 'domain', 'ambulatoire', 'deadline', v_deadline,
    'contact_name', 'Sam Exemple', 'contact_email', 'sam@example.invalid', 'application_mode', 'email'
  ));

  -- Champ piège : réponse positive, rien d'enregistré.
  perform public.submit_jobmatching_offer(jsonb_build_object(
    'institution_name', 'Robot', 'title', 'Spam', 'website', 'http://spam.invalid'));

  v_refused := false;
  begin
    perform public.submit_jobmatching_offer(jsonb_build_object(
      'institution_id', current_setting('heds_test.jm_hidden_id'), 'title', 'Masquée', 'offer_type', 'emploi',
      'domain', 'musculo', 'deadline', v_deadline, 'contact_name', 'Alex', 'contact_email', 'a@example.invalid'));
  exception when others then v_refused := sqlstate = '22023';
  end;
  if not v_refused then raise exception 'A hidden institution must be refused'; end if;

  v_refused := false;
  begin
    perform public.submit_jobmatching_offer(jsonb_build_object(
      'institution_name', 'Cabinet', 'canton', 'VS', 'locality', 'Sion', 'title', 'Trop loin', 'offer_type', 'emploi',
      'domain', 'musculo', 'deadline', ((now() at time zone 'Europe/Zurich')::date + 400)::text,
      'contact_name', 'Alex', 'contact_email', 'a@example.invalid'));
  exception when others then v_refused := sqlstate = '22023';
  end;
  if not v_refused then raise exception 'A deadline beyond twelve months must be refused'; end if;

  v_refused := false;
  begin
    perform public.submit_jobmatching_offer(jsonb_build_object(
      'institution_name', 'Cabinet', 'canton', 'VS', 'locality', 'Sion', 'title', 'Adresse', 'offer_type', 'emploi',
      'domain', 'musculo', 'deadline', v_deadline, 'contact_name', 'Alex', 'contact_email', 'pas-une-adresse'));
  exception when others then v_refused := sqlstate = '22023';
  end;
  if not v_refused then raise exception 'An invalid e-mail must be refused'; end if;

  -- Rien n'est visible avant validation, et la table reste fermée.
  if exists (select 1 from public.jobmatching_public_offers()) then
    if exists (select 1 from public.jobmatching_public_offers() o where o.institution_name like '%des Tests') then
      raise exception 'A pending offer must not be public';
    end if;
  end if;

  v_refused := false;
  begin
    perform 1 from public.jobmatching_offers;
  exception when insufficient_privilege then v_refused := true;
  end;
  if not v_refused then raise exception 'A visitor must not read the offers table'; end if;

  v_refused := false;
  begin
    perform public.apply_jobmatching_offer(gen_random_uuid(), null);
  exception when insufficient_privilege then v_refused := true;
  end;
  if not v_refused then raise exception 'A visitor must not apply'; end if;
end
$visitor$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('heds_test.jm_student_uid'), true);

do $student_before$
declare
  v_changed integer;
begin
  if exists (select 1 from public.jobmatching_offers) then
    raise exception 'A student must not read the offers table';
  end if;
  with changed as (
    update public.jobmatching_offers set status = 'published' returning 1
  ) select count(*) into v_changed from changed;
  if v_changed <> 0 then
    raise exception 'A student must not publish an offer';
  end if;
end
$student_before$;

select set_config('request.jwt.claim.sub', current_setting('heds_test.jm_admin_uid'), true);

do $admin$
declare
  v_row public.jobmatching_offers%rowtype;
  v_count integer;
begin
  select count(*) into v_count from public.jobmatching_offers where institution_name like '%des Tests';
  if v_count <> 2 then
    raise exception 'Exactly two stored offers expected (honeypot and invalid ones dropped), got %', v_count;
  end if;

  select * into v_row from public.jobmatching_offers where institution_id = current_setting('heds_test.jm_institution_id');
  if v_row.institution_name <> 'Clinique des Tests' or not v_row.is_partner or v_row.locality <> 'Sion'
     or v_row.canton <> 'VS' or v_row.title <> 'Physiothérapeute 80 %' or v_row.contact_email <> 'alex@example.invalid'
     or v_row.status <> 'pending' or v_row.client_key is null then
    raise exception 'Stored partner offer is not cleaned as expected: %', row_to_json(v_row);
  end if;

  select * into v_row from public.jobmatching_offers where institution_name = 'Cabinet Indépendant des Tests';
  if v_row.is_partner or v_row.canton <> 'VD' then
    raise exception 'A typed institution must be stored as non partner: %', row_to_json(v_row);
  end if;

  update public.jobmatching_offers
  set status = 'published', reviewed_by = auth.uid(), reviewed_at = now()
  where institution_name like '%des Tests';
  get diagnostics v_count = row_count;
  if v_count <> 2 then
    raise exception 'An administrator must be able to publish offers';
  end if;
end
$admin$;

reset role;
set local role anon;
select set_config('request.jwt.claim.sub', '', true);

do $visitor_after$
declare
  v_row record;
begin
  select * into v_row from public.jobmatching_public_offers() o where o.institution_name = 'Clinique des Tests';
  if not found then
    raise exception 'A published offer must be public';
  end if;
  if v_row.contact_email is not null then
    raise exception 'The contact e-mail must stay hidden when candidates apply on the platform';
  end if;

  select * into v_row from public.jobmatching_public_offers() o where o.institution_name = 'Cabinet Indépendant des Tests';
  if v_row.contact_email <> 'sam@example.invalid' then
    raise exception 'The contact e-mail must be shown when the institution asks for e-mails';
  end if;
end
$visitor_after$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('heds_test.jm_student_uid'), true);

do $student$
declare
  v_offer uuid;
  v_email_offer uuid;
  v_application uuid;
  v_refused boolean;
begin
  select o.id into v_offer from public.jobmatching_public_offers() o where o.institution_name = 'Clinique des Tests';
  select o.id into v_email_offer from public.jobmatching_public_offers() o where o.institution_name = 'Cabinet Indépendant des Tests';

  v_application := public.apply_jobmatching_offer(v_offer, '  Disponible dès mars.  ');
  if v_application is null then raise exception 'A student must be able to apply'; end if;

  v_refused := false;
  begin
    perform public.apply_jobmatching_offer(v_offer, null);
  exception when unique_violation then v_refused := true;
  end;
  if not v_refused then raise exception 'A second application to the same offer must be refused'; end if;

  v_refused := false;
  begin
    perform public.apply_jobmatching_offer(v_email_offer, null);
  exception when others then v_refused := sqlstate = '22023';
  end;
  if not v_refused then raise exception 'An e-mail-only offer must refuse platform applications'; end if;

  if (select message from public.jobmatching_applications where id = v_application) <> 'Disponible dès mars.' then
    raise exception 'The student must see their own application';
  end if;

  update public.jobmatching_applications set status = 'acceptee' where id = v_application;
  if (select status from public.jobmatching_applications where id = v_application) <> 'envoyee' then
    raise exception 'A student must not change the follow-up status';
  end if;

  if not public.withdraw_jobmatching_application(v_application) then
    raise exception 'A student must be able to withdraw';
  end if;
  if public.apply_jobmatching_offer(v_offer, 'Je reviens') <> v_application then
    raise exception 'Applying again after a withdrawal must reopen the same application';
  end if;

  insert into public.jobmatching_favorites (offer_id) values (v_offer);
  if (select count(*) from public.jobmatching_favorites) <> 1 then
    raise exception 'A student must see their own favourite';
  end if;

  v_refused := false;
  begin
    insert into public.jobmatching_favorites (user_id, offer_id)
    values (current_setting('heds_test.jm_admin_uid')::uuid, v_email_offer);
  exception when insufficient_privilege then v_refused := true;
  end;
  if not v_refused then raise exception 'A student must not add a favourite for someone else'; end if;

  -- Espace étudiant : candidatures et favoris avec leur offre.
  if (select count(*) from public.jobmatching_my_applications() m where m.offer_id = v_offer and m.offer_open and m.status = 'envoyee') <> 1 then
    raise exception 'A student must see their application with its open offer';
  end if;
  if (select count(*) from public.jobmatching_my_favorites() f where f.offer_id = v_offer and f.title = 'Physiothérapeute 80 %') <> 1 then
    raise exception 'A student must see their favourite with its offer';
  end if;

  -- Matching : offre écartée, critères par défaut puis enregistrés.
  insert into public.jobmatching_dismissals (offer_id) values (v_email_offer);
  v_refused := false;
  begin
    insert into public.jobmatching_dismissals (user_id, offer_id)
    values (current_setting('heds_test.jm_admin_uid')::uuid, v_offer);
  exception when insufficient_privilege then v_refused := true;
  end;
  if not v_refused then raise exception 'A student must not dismiss an offer for someone else'; end if;

  if (select saved from public.jobmatching_my_preferences()) then
    raise exception 'Preferences must not be saved before the student chooses them';
  end if;
  insert into public.jobmatching_preferences (cantons, languages, domains)
  values (array['VS', 'VD'], array['fr'], array['musculo']);
  if not (select saved and cantons = array['VS', 'VD'] from public.jobmatching_my_preferences()) then
    raise exception 'Saved preferences must be returned';
  end if;
  v_refused := false;
  begin
    insert into public.jobmatching_preferences (domains) values (array['astrologie']);
  exception when check_violation or unique_violation then v_refused := true;
  end;
  if not v_refused then raise exception 'Unknown matching criteria must be refused'; end if;

  v_refused := false;
  begin
    perform 1 from public.jobmatching_offer_applications(v_offer);
  exception when insufficient_privilege then v_refused := true;
  end;
  if not v_refused then raise exception 'A student must not list the applicants of an offer'; end if;
end
$student$;

select set_config('request.jwt.claim.sub', current_setting('heds_test.jm_admin_uid'), true);

do $admin_follow_up$
begin
  if exists (select 1 from public.jobmatching_favorites) then
    raise exception 'Favourites stay private, even for administrators';
  end if;
  if exists (select 1 from public.jobmatching_dismissals) or exists (select 1 from public.jobmatching_preferences) then
    raise exception 'Matching choices stay private, even for administrators';
  end if;
  if not exists (
    select 1 from public.jobmatching_offer_applications(
      (select o.id from public.jobmatching_offers o where o.institution_name = 'Clinique des Tests'))
    where student_email is not null and status = 'envoyee' and notified_at is null
  ) then
    raise exception 'An administrator must see the applicant of an offer';
  end if;
  update public.jobmatching_applications set status = 'vue'
  where user_id = current_setting('heds_test.jm_student_uid')::uuid;
  if not found then
    raise exception 'An administrator must be able to follow up applications';
  end if;
end
$admin_follow_up$;

reset role;

-- Date limite passée : l'offre quitte la page publique (l'effacement après 90 jours est fait
-- par la tâche planifiée, voir scripts/supabase/install-jobmatching-scheduler.sql).
do $expiry$
begin
  update public.jobmatching_offers set deadline = (now() at time zone 'Europe/Zurich')::date - 1
  where institution_name = 'Clinique des Tests';
  if exists (select 1 from public.jobmatching_public_offers() o where o.institution_name = 'Clinique des Tests') then
    raise exception 'An expired offer must leave the public page';
  end if;
end
$expiry$;

-- Garde-fou contre l'envoi en masse depuis une même connexion.
set local role anon;
do $flood$
declare
  v_refused boolean := false;
  v_deadline text := ((now() at time zone 'Europe/Zurich')::date + 30)::text;
  n integer;
begin
  for n in 1..3 loop
    perform public.submit_jobmatching_offer(jsonb_build_object(
      'institution_name', 'Lot des Tests ' || n, 'canton', 'VS', 'locality', 'Sion', 'title', 'Offre ' || n,
      'offer_type', 'emploi', 'domain', 'musculo', 'deadline', v_deadline,
      'contact_name', 'Lot', 'contact_email', 'lot' || n || '@example.invalid'));
  end loop;
  begin
    perform public.submit_jobmatching_offer(jsonb_build_object(
      'institution_name', 'Lot des Tests 6', 'canton', 'VS', 'locality', 'Sion', 'title', 'Offre 6',
      'offer_type', 'emploi', 'domain', 'musculo', 'deadline', v_deadline,
      'contact_name', 'Lot', 'contact_email', 'lot6@example.invalid'));
  exception when others then v_refused := sqlstate = 'P0001';
  end;
  if not v_refused then raise exception 'A sixth offer within an hour from the same connection must be refused'; end if;
end
$flood$;

reset role;
rollback;
