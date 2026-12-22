-- Jobmatching : fiches des institutions non partenaires.
--
-- Une institution hors de la liste des partenaires peut publier une offre. Quand
-- l'administration publie cette offre, une fiche « non partenaire » est créée (ou retrouvée)
-- dans public.jobmatching_institutions, dans la même transaction. Ces fiches vivent dans une
-- table à part : public.institutions, lue par les stages, la votation, la carte et les places,
-- ne reçoit aucune ligne. Une fiche reste quand ses offres sont effacées.
--
-- Accès :
--   - visiteur sans compte : nom, lieu et statut des fiches dans la liste du formulaire
--     (fonction jobmatching_institution_choices), jamais la table ;
--   - compte connecté : lecture des fiches (nom, lieu, site web) ;
--   - administration (public.app_is_privileged()) : création, correction, suppression.
-- Aucune coordonnée de contact n'est gardée dans la fiche.

-- 1. Clé de comparaison des noms (sans accents, casse ni ponctuation) --------------------------

create or replace function public.jobmatching_name_key(p_name text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select btrim(regexp_replace(
    translate(
      lower(coalesce(p_name, '')),
      'àáâãäåāçćčèéêëēęìíîïīñńòóôõöøōùúûüūýÿžšœæß',
      'aaaaaaaccceeeeeeiiiiinnooooooouuuuuyyzsoas'
    ),
    '[^a-z0-9]+', ' ', 'g'
  ));
$$;

-- 2. Fiches non partenaires ----------------------------------------------------------------

create table if not exists public.jobmatching_institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 160),
  name_key text generated always as (public.jobmatching_name_key(name)) stored,
  locality text check (locality is null or length(btrim(locality)) between 2 and 120),
  canton text check (canton is null or canton ~ '^[A-Z]{2}$'),
  website text check (website is null or (length(website) <= 300 and website ~ '^https?://')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users(id) on delete set null
);

-- Un même nom (sans accents ni casse) ne donne qu'une fiche.
create unique index if not exists jobmatching_institutions_name_key_idx
  on public.jobmatching_institutions (name_key);

create or replace trigger jobmatching_institutions_updated_at
before update on public.jobmatching_institutions
for each row execute function public.set_updated_at();

alter table public.jobmatching_institutions enable row level security;

create policy jobmatching_institutions_read on public.jobmatching_institutions
  for select to authenticated using (true);

create policy jobmatching_institutions_admin_insert on public.jobmatching_institutions
  for insert to authenticated with check ((select public.app_is_privileged()));

create policy jobmatching_institutions_admin_update on public.jobmatching_institutions
  for update to authenticated
  using ((select public.app_is_privileged()))
  with check ((select public.app_is_privileged()));

create policy jobmatching_institutions_admin_delete on public.jobmatching_institutions
  for delete to authenticated using ((select public.app_is_privileged()));

revoke all on table public.jobmatching_institutions from anon, authenticated;
grant select, insert, update, delete on table public.jobmatching_institutions to authenticated;
grant all on table public.jobmatching_institutions to service_role;

-- 3. Offre rattachée à une fiche non partenaire --------------------------------------------

alter table public.jobmatching_offers
  add column if not exists external_institution_id uuid
    references public.jobmatching_institutions(id) on delete set null;

do $constraint$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'jobmatching_offers_one_institution'
      and conrelid = 'public.jobmatching_offers'::regclass
  ) then
    alter table public.jobmatching_offers
      add constraint jobmatching_offers_one_institution
      check (institution_id is null or external_institution_id is null);
  end if;
end
$constraint$;

create index if not exists jobmatching_offers_external_institution_idx
  on public.jobmatching_offers (external_institution_id)
  where external_institution_id is not null;

-- À la publication d'une offre hors liste : fiche retrouvée par son nom, sinon créée.
-- Une offre refusée ou en attente ne crée rien.
create or replace function public.jobmatching_offer_external_institution()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if new.status = 'published'
     and (tg_op = 'INSERT' or old.status is distinct from 'published')
     and new.institution_id is null
     and new.external_institution_id is null then
    select ji.id into v_id
    from public.jobmatching_institutions ji
    where ji.name_key = public.jobmatching_name_key(new.institution_name);

    if v_id is null then
      insert into public.jobmatching_institutions (name, locality, canton, created_by)
      values (
        btrim(new.institution_name),
        nullif(btrim(coalesce(new.locality, '')), ''),
        nullif(btrim(coalesce(new.canton, '')), ''),
        auth.uid()
      )
      on conflict (name_key) do nothing
      returning id into v_id;

      if v_id is null then
        select ji.id into v_id
        from public.jobmatching_institutions ji
        where ji.name_key = public.jobmatching_name_key(new.institution_name);
      end if;
    end if;

    new.external_institution_id := v_id;
  end if;
  return new;
end;
$$;

create or replace trigger jobmatching_offers_external_institution
before insert or update of status on public.jobmatching_offers
for each row execute function public.jobmatching_offer_external_institution();

-- 4. Liste du formulaire : partenaires et fiches non partenaires --------------------------

-- Nom, lieu et statut seulement. Les partenaires masqués ne sont pas proposés.
create or replace function public.jobmatching_institution_choices()
returns table (id text, name text, locality text, canton text, is_partner boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.name, c.locality, c.canton, c.is_partner
  from (
    select i."InstitutionId" as id, btrim(i."Name") as name,
           nullif(btrim(i."Locality"), '') as locality, nullif(btrim(i."Canton"), '') as canton,
           true as is_partner
    from public.institutions i
    where coalesce(i.is_hidden, false) = false
      and length(btrim(coalesce(i."Name", ''))) >= 2
    union all
    select ji.id::text, btrim(ji.name), ji.locality, ji.canton, false
    from public.jobmatching_institutions ji
  ) c
  order by c.name;
$$;

-- Noms proches d'un nom donné, pour éviter les doublons à la validation (administration).
create or replace function public.jobmatching_similar_institutions(p_name text)
returns table (kind text, id text, name text, locality text, canton text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_key text := public.jobmatching_name_key(p_name);
begin
  if not public.app_is_privileged() then
    raise exception 'Réservé à l''administration.' using errcode = '42501';
  end if;
  if length(v_key) < 3 then
    return;
  end if;

  return query
  select c.kind, c.id, c.name, c.locality, c.canton
  from (
    select 'partner'::text as kind, i."InstitutionId" as id, btrim(i."Name") as name,
           nullif(btrim(i."Locality"), '') as locality, nullif(btrim(i."Canton"), '') as canton,
           public.jobmatching_name_key(i."Name") as k
    from public.institutions i
    where coalesce(i.is_hidden, false) = false
    union all
    select 'external', ji.id::text, ji.name, ji.locality, ji.canton, ji.name_key
    from public.jobmatching_institutions ji
  ) c
  where c.k = v_key
     or (length(c.k) >= 4 and strpos(v_key, c.k) > 0)
     or (length(v_key) >= 4 and strpos(c.k, v_key) > 0)
  order by (c.k = v_key) desc, c.name
  limit 8;
end;
$$;

-- 5. Dépôt d'une offre : une fiche non partenaire peut être choisie dans la liste -------------

-- Même fonction que dans 20261221130000, avec le choix d'une fiche non partenaire
-- (external_institution_id) : le nom vient alors de la fiche.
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
  v_external_text text := nullif(btrim(coalesce(p_offer->>'external_institution_id', '')), '');
  v_external_id uuid;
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

  if v_institution_id is not null and v_external_text is not null then
    raise exception 'Choisissez une seule institution.' using errcode = '22023';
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

  -- Fiche non partenaire déjà validée : le nom vient de la fiche.
  if v_external_text is not null then
    if v_external_text !~ '^[0-9a-fA-F-]{36}$' then
      raise exception 'Institution inconnue : choisissez-la dans la liste ou indiquez son nom.' using errcode = '22023';
    end if;
    v_external_id := v_external_text::uuid;
    select btrim(ji.name),
           coalesce(nullif(v_locality, ''), ji.locality, ''),
           coalesce(nullif(v_canton, ''), ji.canton, '')
      into v_institution_name, v_locality, v_canton
    from public.jobmatching_institutions ji
    where ji.id = v_external_id;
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
    institution_id, external_institution_id, institution_name, title, offer_type, domain, canton,
    locality, workload, duration, starts_on, deadline, description, contact_name, contact_email,
    contact_phone, application_mode, apply_url, client_key
  ) values (
    v_institution_id,
    v_external_id,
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

-- 6. Offres visibles, avec la fiche non partenaire ----------------------------------------

-- Comme jobmatching_public_offers(), avec external_institution_id pour relier l'offre à sa fiche.
create or replace function public.jobmatching_open_offers()
returns table (
  id uuid,
  institution_id text,
  external_institution_id uuid,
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
  published_at timestamptz,
  language text
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.institution_id, o.external_institution_id, o.institution_name, o.is_partner,
         o.title, o.offer_type, o.domain, o.canton, o.locality, o.workload, o.duration, o.starts_on,
         o.deadline, o.description, o.application_mode,
         case when o.application_mode = 'email' then o.contact_email end,
         case when o.application_mode = 'lien' then o.apply_url end,
         coalesce(o.reviewed_at, o.created_at),
         nullif(lower(btrim(coalesce(i."Language", ''))), '')
  from public.jobmatching_offers o
  left join public.institutions i on i."InstitutionId" = o.institution_id
  where o.status = 'published'
    and o.deadline >= (now() at time zone 'Europe/Zurich')::date
  order by o.deadline, o.created_at;
$$;

revoke all on function public.jobmatching_name_key(text) from public;
revoke all on function public.jobmatching_offer_external_institution() from public;
revoke all on function public.jobmatching_institution_choices() from public;
revoke all on function public.jobmatching_similar_institutions(text) from public;
revoke all on function public.jobmatching_open_offers() from public;

grant execute on function public.jobmatching_name_key(text) to anon, authenticated, service_role;
grant execute on function public.jobmatching_institution_choices() to anon, authenticated, service_role;
grant execute on function public.jobmatching_similar_institutions(text) to authenticated, service_role;
grant execute on function public.jobmatching_open_offers() to anon, authenticated, service_role;

notify pgrst, 'reload schema';
