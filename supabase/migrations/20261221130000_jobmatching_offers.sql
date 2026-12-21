-- Jobmatching : offres d'emploi des institutions, candidatures et favoris des étudiants.
--
-- Une institution publie une offre sans compte, depuis la page publique /jobmatching/publier.
-- Les institutions partenaires de la HEdS (table public.institutions) se choisissent dans une
-- liste ; les autres donnent leur nom. Chaque offre attend la validation d'un administrateur
-- avant d'être visible (le serveur envoie un e-mail de notification, voir
-- backend/supabase/jobmatchingNotifier.js). Une offre disparaît de la page à sa date limite,
-- puis elle est effacée 90 jours plus tard avec ses candidatures et ses favoris, par la tâche
-- planifiée de scripts/supabase/install-jobmatching-scheduler.sql.
--
-- Accès :
--   - visiteur sans compte : liste des institutions partenaires (nom et lieu seulement),
--     offres publiées et non échues, dépôt d'une offre ; tout passe par des fonctions
--     contrôlées, jamais par la table ;
--   - étudiant connecté : mêmes lectures, ses propres candidatures et favoris ;
--   - administration (public.app_is_privileged()) : lecture et validation de toutes les offres
--     et candidatures.

-- 1. Offres ---------------------------------------------------------------------------------

create table if not exists public.jobmatching_offers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  institution_id text references public.institutions("InstitutionId") on delete set null,
  institution_name text not null check (length(btrim(institution_name)) between 2 and 160),
  is_partner boolean generated always as (institution_id is not null) stored,
  title text not null check (length(btrim(title)) between 3 and 140),
  offer_type text not null check (offer_type in ('emploi', 'remplacement', 'job_ete')),
  domain text not null check (domain in ('musculo', 'neuro_geriatrie', 'soins_aigus', 'readaptation', 'ambulatoire', 'pediatrie')),
  canton text not null check (canton ~ '^[A-Z]{2}$'),
  locality text not null check (length(btrim(locality)) between 2 and 120),
  workload text check (workload is null or length(workload) <= 60),
  duration text check (duration is null or length(duration) <= 60),
  starts_on date,
  deadline date not null,
  description text check (description is null or length(description) <= 4000),
  contact_name text not null check (length(btrim(contact_name)) between 2 and 120),
  contact_email text not null check (length(contact_email) between 5 and 200 and contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  contact_phone text check (contact_phone is null or length(contact_phone) <= 40),
  application_mode text not null default 'plateforme' check (application_mode in ('plateforme', 'email', 'lien')),
  apply_url text check (apply_url is null or (length(apply_url) <= 500 and apply_url ~ '^https://')),
  status text not null default 'pending' check (status in ('pending', 'published', 'rejected', 'archived')),
  review_note text check (review_note is null or length(review_note) <= 2000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  notified_at timestamptz,
  notify_attempts integer not null default 0 check (notify_attempts between 0 and 50),
  client_key text check (client_key is null or client_key ~ '^[0-9a-f]{32}$'),
  constraint jobmatching_offers_apply_url_required check (application_mode <> 'lien' or apply_url is not null)
);

create index if not exists jobmatching_offers_public_idx
  on public.jobmatching_offers (deadline)
  where status = 'published';
create index if not exists jobmatching_offers_status_idx
  on public.jobmatching_offers (status, created_at desc);
create index if not exists jobmatching_offers_institution_idx
  on public.jobmatching_offers (institution_id)
  where institution_id is not null;
create index if not exists jobmatching_offers_client_idx
  on public.jobmatching_offers (client_key, created_at desc)
  where client_key is not null;
create index if not exists jobmatching_offers_notify_idx
  on public.jobmatching_offers (created_at)
  where status = 'pending' and notified_at is null;

alter table public.jobmatching_offers enable row level security;

revoke all on table public.jobmatching_offers from public, anon, authenticated;
grant select, update on table public.jobmatching_offers to authenticated;
grant all on table public.jobmatching_offers to service_role;

create policy jobmatching_offers_admin_read on public.jobmatching_offers
for select to authenticated
using ((select public.app_is_privileged()));

create policy jobmatching_offers_admin_update on public.jobmatching_offers
for update to authenticated
using ((select public.app_is_privileged()))
with check ((select public.app_is_privileged()));

create or replace trigger jobmatching_offers_updated_at
before update on public.jobmatching_offers
for each row execute function public.set_updated_at();

-- 2. Candidatures et favoris -----------------------------------------------------------------

create table if not exists public.jobmatching_applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  offer_id uuid not null references public.jobmatching_offers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  message text check (message is null or length(message) <= 2000),
  status text not null default 'envoyee' check (status in ('envoyee', 'vue', 'entretien', 'acceptee', 'refusee', 'retiree')),
  unique (offer_id, user_id)
);

create index if not exists jobmatching_applications_user_idx
  on public.jobmatching_applications (user_id, created_at desc);

alter table public.jobmatching_applications enable row level security;

revoke all on table public.jobmatching_applications from public, anon, authenticated;
grant select, update on table public.jobmatching_applications to authenticated;
grant all on table public.jobmatching_applications to service_role;

create policy jobmatching_applications_read on public.jobmatching_applications
for select to authenticated
using (user_id = (select auth.uid()) or (select public.app_is_privileged()));

-- Le suivi (vue, entretien, acceptée, refusée) est tenu par l'administration ;
-- l'étudiant retire sa candidature par withdraw_jobmatching_application().
create policy jobmatching_applications_admin_update on public.jobmatching_applications
for update to authenticated
using ((select public.app_is_privileged()))
with check ((select public.app_is_privileged()));

create or replace trigger jobmatching_applications_updated_at
before update on public.jobmatching_applications
for each row execute function public.set_updated_at();

create table if not exists public.jobmatching_favorites (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  offer_id uuid not null references public.jobmatching_offers(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, offer_id)
);

create index if not exists jobmatching_favorites_offer_idx
  on public.jobmatching_favorites (offer_id);

alter table public.jobmatching_favorites enable row level security;

revoke all on table public.jobmatching_favorites from public, anon, authenticated;
grant select, insert, delete on table public.jobmatching_favorites to authenticated;
grant all on table public.jobmatching_favorites to service_role;

create policy jobmatching_favorites_own_read on public.jobmatching_favorites
for select to authenticated
using (user_id = (select auth.uid()));

create policy jobmatching_favorites_own_insert on public.jobmatching_favorites
for insert to authenticated
with check (user_id = (select auth.uid()));

create policy jobmatching_favorites_own_delete on public.jobmatching_favorites
for delete to authenticated
using (user_id = (select auth.uid()));

-- 3. Lectures publiques ----------------------------------------------------------------------

-- Institutions partenaires proposées dans le formulaire : identifiant, nom et lieu seulement
-- (les coordonnées des chefs de service restent fermées aux visiteurs).
create or replace function public.jobmatching_partner_institutions()
returns table (id text, name text, locality text, canton text)
language sql
stable
security definer
set search_path = ''
as $$
  select i."InstitutionId", btrim(i."Name"), nullif(btrim(i."Locality"), ''), nullif(btrim(i."Canton"), '')
  from public.institutions i
  where coalesce(i.is_hidden, false) = false
    and length(btrim(coalesce(i."Name", ''))) >= 2
  order by btrim(i."Name");
$$;

-- Offres visibles : publiées et dont la date limite n'est pas passée. L'adresse de contact
-- n'est donnée que si l'institution a choisi la candidature par e-mail.
create or replace function public.jobmatching_public_offers()
returns table (
  id uuid,
  institution_id text,
  institution_name text,
  is_partner boolean,
  title text,
  offer_type text,
  domain text,
  canton text,
  locality text,
  workload text,
  duration text,
  starts_on date,
  deadline date,
  description text,
  application_mode text,
  contact_email text,
  apply_url text,
  published_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.institution_id, o.institution_name, o.is_partner, o.title, o.offer_type, o.domain,
         o.canton, o.locality, o.workload, o.duration, o.starts_on, o.deadline, o.description,
         o.application_mode,
         case when o.application_mode = 'email' then o.contact_email end,
         case when o.application_mode = 'lien' then o.apply_url end,
         coalesce(o.reviewed_at, o.created_at)
  from public.jobmatching_offers o
  where o.status = 'published'
    and o.deadline >= (now() at time zone 'Europe/Zurich')::date
  order by o.deadline, o.created_at;
$$;

-- 4. Dépôt d'une offre (visiteur sans compte) ------------------------------------------------

-- Garde-fous contre l'envoi en masse : 5 offres par heure et par connexion (empreinte md5 de
-- l'adresse IP, l'adresse n'est pas conservée), 15 par jour et par adresse e-mail, 200 par
-- heure au total. Champ piège « website » : un robot qui le remplit reçoit une réponse
-- positive, mais rien n'est enregistré.
create or replace function public.submit_jobmatching_offer(p_offer jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recent integer;
  v_today date := (now() at time zone 'Europe/Zurich')::date;
  v_institution_id text := nullif(btrim(coalesce(p_offer->>'institution_id', '')), '');
  v_institution_name text := btrim(coalesce(p_offer->>'institution_name', ''));
  v_canton text := upper(btrim(coalesce(p_offer->>'canton', '')));
  v_locality text := btrim(coalesce(p_offer->>'locality', ''));
  v_email text := lower(btrim(coalesce(p_offer->>'contact_email', '')));
  v_mode text := coalesce(nullif(btrim(coalesce(p_offer->>'application_mode', '')), ''), 'plateforme');
  v_deadline_text text := nullif(btrim(coalesce(p_offer->>'deadline', '')), '');
  v_start_text text := nullif(btrim(coalesce(p_offer->>'starts_on', '')), '');
  v_deadline date;
  v_start date;
  v_forwarded text;
  v_ip text;
  v_client_key text;
begin
  if p_offer is null or jsonb_typeof(p_offer) <> 'object' then
    raise exception 'Offre invalide.' using errcode = '22023';
  end if;

  if nullif(btrim(coalesce(p_offer->>'website', '')), '') is not null then
    return true;
  end if;

  -- Adresse du visiteur ajoutée par la passerelle (dernière entrée, non falsifiable par le client).
  begin
    v_forwarded := nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for';
  exception when others then
    v_forwarded := null;
  end;
  v_ip := nullif(btrim(regexp_replace(coalesce(v_forwarded, ''), '^.*,', '')), '');
  if v_ip is not null then
    v_client_key := md5('jobmatching-offer:' || v_ip);
  end if;

  if v_client_key is not null then
    select count(*) into v_recent
    from public.jobmatching_offers o
    where o.client_key = v_client_key
      and o.created_at > now() - interval '1 hour';
    if v_recent >= 5 then
      raise exception 'Trop d''offres envoyées depuis cette connexion. Merci de réessayer dans une heure.'
        using errcode = 'P0001', hint = 'rate_limited';
    end if;
  end if;

  select count(*) into v_recent
  from public.jobmatching_offers o
  where o.contact_email = v_email
    and o.created_at > now() - interval '1 day';
  if v_recent >= 15 then
    raise exception 'Beaucoup d''offres ont déjà été reçues aujourd''hui pour cette adresse e-mail. Merci de réessayer demain.'
      using errcode = 'P0001', hint = 'rate_limited';
  end if;

  select count(*) into v_recent
  from public.jobmatching_offers o
  where o.created_at > now() - interval '1 hour';
  if v_recent >= 200 then
    raise exception 'Trop d''offres reçues pour le moment. Merci de réessayer plus tard.'
      using errcode = 'P0001', hint = 'rate_limited';
  end if;

  -- Institution partenaire : le nom vient de la table, pas du formulaire.
  if v_institution_id is not null then
    select btrim(i."Name"),
           coalesce(nullif(v_locality, ''), nullif(btrim(i."Locality"), ''), ''),
           coalesce(nullif(v_canton, ''), upper(nullif(btrim(i."Canton"), '')), '')
      into v_institution_name, v_locality, v_canton
    from public.institutions i
    where i."InstitutionId" = v_institution_id
      and coalesce(i.is_hidden, false) = false;
    if not found then
      raise exception 'Institution inconnue : choisissez-la dans la liste ou indiquez son nom.' using errcode = '22023';
    end if;
  end if;

  if v_deadline_text is null or v_deadline_text !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'La date limite est obligatoire.' using errcode = '22023';
  end if;
  v_deadline := v_deadline_text::date;
  if v_deadline < v_today or v_deadline > v_today + 366 then
    raise exception 'La date limite doit tomber dans les douze prochains mois.' using errcode = '22023';
  end if;

  if v_start_text is not null then
    if v_start_text !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'La date d''entrée en fonction est invalide.' using errcode = '22023';
    end if;
    v_start := v_start_text::date;
  end if;

  insert into public.jobmatching_offers (
    institution_id, institution_name, title, offer_type, domain, canton, locality, workload, duration,
    starts_on, deadline, description, contact_name, contact_email, contact_phone, application_mode,
    apply_url, client_key
  ) values (
    v_institution_id,
    v_institution_name,
    btrim(coalesce(p_offer->>'title', '')),
    btrim(coalesce(p_offer->>'offer_type', '')),
    btrim(coalesce(p_offer->>'domain', '')),
    v_canton,
    v_locality,
    nullif(btrim(coalesce(p_offer->>'workload', '')), ''),
    nullif(btrim(coalesce(p_offer->>'duration', '')), ''),
    v_start,
    v_deadline,
    nullif(btrim(coalesce(p_offer->>'description', '')), ''),
    btrim(coalesce(p_offer->>'contact_name', '')),
    v_email,
    nullif(btrim(coalesce(p_offer->>'contact_phone', '')), ''),
    v_mode,
    case when v_mode = 'lien' then nullif(btrim(coalesce(p_offer->>'apply_url', '')), '') end,
    v_client_key
  );

  return true;
exception
  when check_violation or invalid_datetime_format or datetime_field_overflow then
    raise exception 'Merci de vérifier les champs du formulaire (titre, type, domaine, lieu, contact et adresse e-mail valides).'
      using errcode = '22023';
end;
$$;

-- 5. Candidature d'un étudiant ---------------------------------------------------------------

create or replace function public.apply_jobmatching_offer(p_offer_id uuid, p_message text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Connexion requise pour postuler.' using errcode = '42501';
  end if;

  perform 1
  from public.jobmatching_offers o
  where o.id = p_offer_id
    and o.status = 'published'
    and o.application_mode = 'plateforme'
    and o.deadline >= (now() at time zone 'Europe/Zurich')::date;
  if not found then
    raise exception 'Cette offre n''accepte plus de candidatures sur la plateforme.' using errcode = '22023';
  end if;

  insert into public.jobmatching_applications (offer_id, user_id, message)
  values (p_offer_id, v_user, nullif(btrim(coalesce(p_message, '')), ''))
  on conflict (offer_id, user_id) do update
    set status = 'envoyee',
        message = excluded.message
    where public.jobmatching_applications.status = 'retiree'
  returning id into v_id;

  if v_id is null then
    raise exception 'Tu as déjà postulé à cette offre.' using errcode = '23505';
  end if;
  return v_id;
end;
$$;

create or replace function public.withdraw_jobmatching_application(p_application_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.jobmatching_applications a
  set status = 'retiree'
  where a.id = p_application_id
    and a.user_id = auth.uid()
    and a.status in ('envoyee', 'vue', 'entretien');
  return found;
end;
$$;

revoke all on function public.jobmatching_partner_institutions() from public;
revoke all on function public.jobmatching_public_offers() from public;
revoke all on function public.submit_jobmatching_offer(jsonb) from public;
revoke all on function public.apply_jobmatching_offer(uuid, text) from public;
revoke all on function public.withdraw_jobmatching_application(uuid) from public;

grant execute on function public.jobmatching_partner_institutions() to anon, authenticated, service_role;
grant execute on function public.jobmatching_public_offers() to anon, authenticated, service_role;
grant execute on function public.submit_jobmatching_offer(jsonb) to anon, authenticated, service_role;
grant execute on function public.apply_jobmatching_offer(uuid, text) to authenticated, service_role;
grant execute on function public.withdraw_jobmatching_application(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
