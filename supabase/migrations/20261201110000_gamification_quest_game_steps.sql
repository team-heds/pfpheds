-- Étapes de quête validées par les jeux : Mot de la semaine, quiz et duels de quiz.
--
-- Jusqu'ici une étape n'avançait qu'avec LOGIN, POST ou PROFILE_UPDATE (moteur
-- record_my_gamification_action). Les codes QUIZ_COMPLETE, QUIZ_PERFECT et WORD_OF_WEEK
-- étaient pourtant acceptés à la publication, sans jamais pouvoir avancer.
--
-- Les jeux ne passent pas par ce moteur : ils écrivent leur gain directement dans
-- xp_history. La progression est donc calculée à partir de ces gains déjà vérifiés par le
-- serveur, après chaque gain, en fin de transaction. Rien n'est décidé par le navigateur.
--
-- Règles :
--   * les étapes restent dans l'ordre (seule la première étape non terminée avance) ;
--   * un jeu réussi pendant la quête, avant que son étape soit atteinte, compte : le Mot ne
--     se joue qu'une fois par semaine et un quiz n'est payé qu'une fois. Seuls les gains
--     obtenus depuis la publication de la quête sont pris en compte ;
--   * une étape ne réutilise pas les jeux déjà comptés par une étape précédente ;
--   * le moteur existant (LOGIN, POST, PROFILE_UPDATE) n'est pas modifié.
--
-- Migration idempotente, sans écriture sur les données existantes.

-- ---------------------------------------------------------------------------
-- 1. Catalogue : gains de jeu qui font avancer une étape
-- ---------------------------------------------------------------------------

create or replace function gamification_private.quest_step_game_actions(p_action_type text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case upper(btrim(coalesce(p_action_type, '')))
    when 'WORD_OF_WEEK' then array['WORD_OF_WEEK']
    when 'QUIZ_COMPLETE' then array['QUIZ_COMPLETE', 'QUIZ_PERFECT']
    when 'QUIZ_PERFECT' then array['QUIZ_PERFECT']
    when 'QUIZ_DUEL' then array['QUIZ_DUEL_WIN', 'QUIZ_DUEL_DRAW', 'QUIZ_DUEL_LOSS']
  end;
$$;

comment on function gamification_private.quest_step_game_actions(text) is
  'Actions xp_history qui valident une étape de quête de type jeu (null si ce n''est pas un jeu).';

-- Une étape est possible si le moteur d'actions la connaît, ou si c'est un jeu dont la règle
-- de gain n'est pas désactivée (les duels n'ont pas de règle : leur gain est fixe).
create or replace function gamification_private.quest_step_action_supported(p_action_type text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when gamification_private.quest_step_game_actions(p_action_type) is not null then
      not exists (
        select 1
        from gamification_private.action_rules ar
        where ar.action_code = upper(btrim(p_action_type))
          and not ar.is_active
      )
    when p_action_type in ('LOGIN', 'POST', 'PROFILE_UPDATE') then
      exists (
        select 1
        from gamification_private.action_rules ar
        where ar.action_code = p_action_type
          and ar.is_active
      )
    else false
  end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Contrôle de publication : mêmes règles qu'avant, catalogue d'étapes corrigé
-- ---------------------------------------------------------------------------

create or replace function gamification_private.validate_lifecycle_entity(
  p_entity_kind text,
  p_entity_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_errors jsonb := '[]'::jsonb;
  v_warnings jsonb := '[]'::jsonb;
  v_quest public.quests%rowtype;
  v_challenge public.challenges%rowtype;
  v_step_count integer;
  v_invalid_steps integer;
begin
  if p_entity_kind = 'quest' then
    select * into v_quest from public.quests where id = p_entity_id;
    if not found then
      return jsonb_build_object('valid', false, 'errors', jsonb_build_array('quest_not_found'), 'warnings', v_warnings);
    end if;

    if nullif(btrim(v_quest.title), '') is null then
      v_errors := v_errors || jsonb_build_array('title_required');
    end if;
    if nullif(btrim(v_quest.description), '') is null then
      v_errors := v_errors || jsonb_build_array('description_required');
    end if;
    if v_quest.start_date is null or v_quest.end_date is null then
      v_errors := v_errors || jsonb_build_array('dates_required');
    elsif v_quest.end_date <= v_quest.start_date then
      v_errors := v_errors || jsonb_build_array('invalid_date_range');
    end if;
    if coalesce(v_quest.xp_reward, -1) < 0 or coalesce(v_quest.points, -1) < 0 then
      v_errors := v_errors || jsonb_build_array('invalid_reward');
    end if;

    select count(*) into v_step_count
    from public.quest_steps where quest_id = p_entity_id;
    if v_step_count = 0 then
      v_errors := v_errors || jsonb_build_array('steps_required');
    end if;

    select count(*) into v_invalid_steps
    from public.quest_steps qs
    where qs.quest_id = p_entity_id
      and (
        nullif(btrim(qs.title), '') is null
        or qs.action_type is null
        or qs.target_value <= 0
        or not gamification_private.quest_step_action_supported(qs.action_type)
      );
    if v_invalid_steps > 0 then
      v_errors := v_errors || jsonb_build_array('invalid_steps');
    end if;

    return jsonb_build_object(
      'valid', jsonb_array_length(v_errors) = 0,
      'errors', v_errors,
      'warnings', v_warnings,
      'step_count', v_step_count
    );
  elsif p_entity_kind = 'challenge' then
    select * into v_challenge from public.challenges where id = p_entity_id;
    if not found then
      return jsonb_build_object('valid', false, 'errors', jsonb_build_array('challenge_not_found'), 'warnings', v_warnings);
    end if;

    if nullif(btrim(v_challenge.name), '') is null then
      v_errors := v_errors || jsonb_build_array('name_required');
    end if;
    if v_challenge.start_date is null or v_challenge.end_date is null then
      v_errors := v_errors || jsonb_build_array('dates_required');
    elsif v_challenge.end_date < v_challenge.start_date then
      v_errors := v_errors || jsonb_build_array('invalid_date_range');
    end if;
    if v_challenge.target_value <= 0 or coalesce(v_challenge.xp_reward, -1) < 0 then
      v_errors := v_errors || jsonb_build_array('invalid_reward_or_target');
    end if;
    if not exists (
      select 1 from gamification_private.action_rules ar
      where ar.challenge_action = lower(v_challenge.action_type) and ar.is_active = true
    ) then
      v_errors := v_errors || jsonb_build_array('unsupported_action');
    end if;

    return jsonb_build_object(
      'valid', jsonb_array_length(v_errors) = 0,
      'errors', v_errors,
      'warnings', v_warnings
    );
  end if;

  return jsonb_build_object('valid', false, 'errors', jsonb_build_array('unsupported_entity_kind'), 'warnings', v_warnings);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Progression des étapes de jeu
-- ---------------------------------------------------------------------------

create or replace function gamification_private.sync_quest_game_steps(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quest record;
  v_step record;
  v_actions text[];
  v_events integer;
  v_consumed integer;
  v_value integer;
  v_touched boolean;
  v_required integer;
  v_done integer;
  v_completed boolean;
  v_updated integer := 0;
begin
  if p_user_id is null then
    return 0;
  end if;

  -- Une synchronisation à la fois par joueur : deux parties terminées en même temps ne
  -- peuvent pas payer la quête deux fois ni perdre une étape.
  perform pg_advisory_xact_lock(
    hashtext('gamification:quest-game-steps'), hashtext(p_user_id::text)
  );

  for v_quest in
    select
      uqp.id as progress_id,
      uqp.quest_id,
      q.title,
      coalesce(q.xp_reward, q.points, 0) as quest_xp,
      greatest(coalesce(q.start_date, uqp.created_at), q.published_at) as counts_from,
      q.end_date
    from public.user_quest_progress uqp
    join public.quests q on q.id = uqp.quest_id
    where uqp.user_id = p_user_id
      and uqp.status in ('not_started', 'in_progress')
      and q.status = 'active'
      and (q.start_date is null or q.start_date <= now())
      and (q.end_date is null or q.end_date >= now())
    order by uqp.quest_id
    for update of uqp
  loop
    v_touched := false;

    loop
      -- Première étape non terminée, comme dans le moteur d'actions.
      select qs.id, qs.step_order, qs.action_type, qs.target_value
      into v_step
      from public.quest_steps qs
      left join gamification_private.user_quest_step_progress uqsp
        on uqsp.user_id = p_user_id
       and uqsp.quest_id = qs.quest_id
       and uqsp.step_id = qs.id
      where qs.quest_id = v_quest.quest_id
        and uqsp.completed_at is null
      order by qs.step_order, qs.id
      limit 1;
      exit when not found;

      v_actions := gamification_private.quest_step_game_actions(v_step.action_type);
      exit when v_actions is null;

      select count(*) into v_events
      from public.xp_history xh
      where xh.user_id = p_user_id
        and xh.action = any (v_actions)
        and coalesce(xh.amount, 0) > 0
        and xh.occurred_at >= v_quest.counts_from
        and (v_quest.end_date is null or xh.occurred_at <= v_quest.end_date);

      -- Jeux déjà comptés par les étapes précédentes de la même quête.
      select coalesce(sum(done.target_value), 0) into v_consumed
      from public.quest_steps done
      join gamification_private.user_quest_step_progress uqsp
        on uqsp.user_id = p_user_id
       and uqsp.quest_id = done.quest_id
       and uqsp.step_id = done.id
       and uqsp.completed_at is not null
      where done.quest_id = v_quest.quest_id
        and done.id <> v_step.id
        and gamification_private.quest_step_game_actions(done.action_type) && v_actions;

      v_value := least(greatest(v_events - v_consumed, 0), v_step.target_value);
      exit when v_value = 0;

      insert into gamification_private.user_quest_step_progress (
        user_id, quest_id, step_id, current_value, completed_at
      )
      values (
        p_user_id,
        v_quest.quest_id,
        v_step.id,
        v_value,
        case when v_value >= v_step.target_value then now() end
      )
      on conflict (user_id, quest_id, step_id) do update
        set current_value = greatest(
              gamification_private.user_quest_step_progress.current_value,
              excluded.current_value
            ),
            completed_at = coalesce(
              gamification_private.user_quest_step_progress.completed_at,
              excluded.completed_at
            ),
            updated_at = now()
        where gamification_private.user_quest_step_progress.current_value < excluded.current_value
           or (
             gamification_private.user_quest_step_progress.completed_at is null
             and excluded.completed_at is not null
           );

      if found then
        v_touched := true;
      end if;

      exit when v_value < v_step.target_value;
    end loop;

    continue when not v_touched;

    -- Même calcul d'avancement que le moteur d'actions.
    select count(*) into v_required
    from public.quest_steps qs
    where qs.quest_id = v_quest.quest_id and qs.required = true;

    if v_required = 0 then
      select count(*) into v_required
      from public.quest_steps qs
      where qs.quest_id = v_quest.quest_id;
    end if;

    select count(*) into v_done
    from public.quest_steps qs
    join gamification_private.user_quest_step_progress uqsp
      on uqsp.user_id = p_user_id
     and uqsp.quest_id = qs.quest_id
     and uqsp.step_id = qs.id
     and uqsp.completed_at is not null
    where qs.quest_id = v_quest.quest_id
      and (
        qs.required = true
        or not exists (
          select 1 from public.quest_steps required_step
          where required_step.quest_id = v_quest.quest_id
            and required_step.required = true
        )
      );

    v_completed := v_required > 0 and v_done >= v_required;

    update public.user_quest_progress
    set status = case when v_completed then 'completed' else 'in_progress' end,
        progress = case
          when v_required = 0 then 0
          else least(100, round((v_done::numeric * 100) / v_required)::integer)
        end,
        current_step = v_done,
        started_at = coalesce(started_at, now()),
        completed_at = case when v_completed then coalesce(completed_at, now()) end,
        updated_at = now()
    where id = v_quest.progress_id;

    v_updated := v_updated + 1;

    if v_completed and v_quest.quest_xp > 0 then
      -- Clé d'événement partagée avec le moteur : une quête n'est payée qu'une fois.
      perform public.gamification_award_xp_internal(
        p_user_id,
        'QUEST_COMPLETE',
        v_quest.quest_xp,
        'quest:' || v_quest.quest_id::text,
        'quest',
        v_quest.quest_id,
        'Quête complétée: ' || v_quest.title
      );
    end if;
  end loop;

  return v_updated;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Déclenchement : après un gain de jeu, ou après une action du moteur (l'étape suivante
--    peut être un jeu déjà réussi). Différé en fin de transaction, donc après le moteur.
-- ---------------------------------------------------------------------------

create or replace function gamification_private.quest_game_steps_after_xp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(new.amount, 0) > 0 then
    perform gamification_private.sync_quest_game_steps(new.user_id);
  end if;
  return null;
exception when others then
  -- Un incident sur une quête ne doit jamais annuler le gain du jeu ou la connexion.
  -- La progression est recalculée au gain suivant.
  raise warning 'quest game steps skipped for %: %', new.user_id, sqlerrm;
  return null;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger t
    where t.tgname = 'quest_game_steps_after_xp'
      and t.tgrelid = 'public.xp_history'::regclass
      and not t.tgisinternal
  ) then
    create constraint trigger quest_game_steps_after_xp
      after insert on public.xp_history
      deferrable initially deferred
      for each row
      when (new.action in (
        'LOGIN', 'POST', 'PROFILE_UPDATE',
        'WORD_OF_WEEK', 'QUIZ_COMPLETE', 'QUIZ_PERFECT',
        'QUIZ_DUEL_WIN', 'QUIZ_DUEL_DRAW', 'QUIZ_DUEL_LOSS'
      ))
      execute function gamification_private.quest_game_steps_after_xp();
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Droits : fonctions internes uniquement
-- ---------------------------------------------------------------------------

revoke all on function gamification_private.quest_step_game_actions(text) from public, anon, authenticated;
revoke all on function gamification_private.quest_step_action_supported(text) from public, anon, authenticated;
revoke all on function gamification_private.validate_lifecycle_entity(text, uuid) from public, anon, authenticated;
revoke all on function gamification_private.sync_quest_game_steps(uuid) from public, anon, authenticated;
revoke all on function gamification_private.quest_game_steps_after_xp() from public, anon, authenticated;
