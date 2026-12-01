\set ON_ERROR_STOP on

-- Étapes de quête validées par les jeux (Mot, quiz, duels). Tout est annulé à la fin.

begin;

select set_config(
  'request.jwt.claim.sub',
  (
    select au.id::text
    from auth.users au
    join public.user_profiles up on up.user_id = au.id
    where lower(coalesce(up.role, '')) not in (
      'admin', 'super.all', 'adminphysio', 'adminsoins'
    )
    order by au.created_at
    limit 1
  ),
  true
);

select set_config(
  'heds_test.other_uid',
  (
    select au.id::text
    from auth.users au
    join public.user_profiles up on up.user_id = au.id
    where au.id <> current_setting('request.jwt.claim.sub')::uuid
    order by au.created_at
    limit 1
  ),
  true
);

do $setup$
declare
  current_uid uuid := current_setting('request.jwt.claim.sub')::uuid;
  other_uid uuid := current_setting('heds_test.other_uid')::uuid;
begin
  if current_uid is null or other_uid is null then
    raise exception 'Quest game step test requires two auth users';
  end if;

  update gamification_private.rollout_config
  set audience_mode = 'all', rewards_enabled = true
  where singleton;

  update public.challenges set is_active = false where is_active = true;
  update public.badges set is_active = false where is_active = true;
  delete from gamification_private.user_quest_step_progress where user_id in (current_uid, other_uid);
  delete from public.user_quest_progress where user_id in (current_uid, other_uid);
  delete from public.xp_history where user_id = current_uid;
  delete from public.gamification_data where user_id = current_uid;

  insert into public.quests (
    id, title, description, type, difficulty, points, xp_reward, status, start_date, end_date
  ) values
    ('47810000-0000-4000-8000-000000000001', 'Mixte', 'Connexion, Mot, duel', 'challenge', 'EASY', 60, 60, 'active', now() - interval '1 day', now() + interval '1 day'),
    ('47810000-0000-4000-8000-000000000002', 'Deux duels', 'Duel puis deux duels', 'challenge', 'EASY', 40, 40, 'active', now() - interval '1 day', now() + interval '1 day'),
    ('47810000-0000-4000-8000-000000000003', 'Expirée', 'Ne doit pas avancer', 'challenge', 'EASY', 40, 40, 'active', now() - interval '3 days', now() - interval '2 days'),
    ('47810000-0000-4000-8000-000000000004', 'Non attribuée', 'Ne doit pas avancer', 'challenge', 'EASY', 40, 40, 'active', now() - interval '1 day', now() + interval '1 day'),
    ('47810000-0000-4000-8000-000000000005', 'Quiz', 'Un quiz sans faute compte', 'challenge', 'EASY', 30, 30, 'active', now() - interval '1 day', now() + interval '1 day'),
    ('47810000-0000-4000-8000-000000000006', 'Publiée plus tard', 'Pas de gain rétroactif', 'challenge', 'EASY', 30, 30, 'active', now() - interval '1 day', now() + interval '1 day');

  update public.quests set published_at = now() - interval '1 hour'
  where id = '47810000-0000-4000-8000-000000000006';

  insert into public.quest_steps (id, quest_id, step_order, title, required, action_type, target_value) values
    ('47811000-0000-4000-8000-000000000011', '47810000-0000-4000-8000-000000000001', 1, 'Connexion', true, 'LOGIN', 1),
    ('47811000-0000-4000-8000-000000000012', '47810000-0000-4000-8000-000000000001', 2, 'Mot', true, 'WORD_OF_WEEK', 1),
    ('47811000-0000-4000-8000-000000000013', '47810000-0000-4000-8000-000000000001', 3, 'Duel', true, 'QUIZ_DUEL', 1),
    ('47811000-0000-4000-8000-000000000021', '47810000-0000-4000-8000-000000000002', 1, 'Premier duel', true, 'QUIZ_DUEL', 1),
    ('47811000-0000-4000-8000-000000000022', '47810000-0000-4000-8000-000000000002', 2, 'Deux autres duels', true, 'QUIZ_DUEL', 2),
    ('47811000-0000-4000-8000-000000000031', '47810000-0000-4000-8000-000000000003', 1, 'Duel', true, 'QUIZ_DUEL', 1),
    ('47811000-0000-4000-8000-000000000041', '47810000-0000-4000-8000-000000000004', 1, 'Duel', true, 'QUIZ_DUEL', 1),
    ('47811000-0000-4000-8000-000000000051', '47810000-0000-4000-8000-000000000005', 1, 'Quiz', true, 'QUIZ_COMPLETE', 1),
    ('47811000-0000-4000-8000-000000000061', '47810000-0000-4000-8000-000000000006', 1, 'Mot', true, 'WORD_OF_WEEK', 1);

  insert into public.user_quest_progress (user_id, quest_id, status, progress, current_step) values
    (current_uid, '47810000-0000-4000-8000-000000000001', 'not_started', 0, 0),
    (current_uid, '47810000-0000-4000-8000-000000000002', 'not_started', 0, 0),
    (current_uid, '47810000-0000-4000-8000-000000000003', 'not_started', 0, 0),
    (current_uid, '47810000-0000-4000-8000-000000000005', 'not_started', 0, 0),
    (current_uid, '47810000-0000-4000-8000-000000000006', 'not_started', 0, 0),
    (other_uid, '47810000-0000-4000-8000-000000000004', 'not_started', 0, 0);

  -- Mot trouvé avant la quête : il ne doit jamais compter.
  insert into public.xp_history (user_id, amount, action, event_key, occurred_at, total_xp_after)
  values (current_uid, 30, 'WORD_OF_WEEK', 'test-word-old', now() - interval '2 days', 30);
  set constraints all immediate;
  set constraints all deferred;

  if exists (
    select 1 from gamification_private.user_quest_step_progress where user_id = current_uid
  ) then
    raise exception 'A word found before the quest must not count';
  end if;

  -- Mot trouvé pendant la quête, mais avant la connexion exigée par l'étape 1
  -- (et avant la publication de la quête 6).
  insert into public.xp_history (user_id, amount, action, event_key, occurred_at, total_xp_after)
  values (current_uid, 30, 'WORD_OF_WEEK', 'test-word-during', now() - interval '2 hours', 60);
  set constraints all immediate;
  set constraints all deferred;

  if exists (
    select 1 from gamification_private.user_quest_step_progress where user_id = current_uid
  ) then
    raise exception 'A game step must wait for the previous step, and a quest never counts a game played before it was published';
  end if;
end
$setup$;

set local role authenticated;

do $login$
declare
  result jsonb;
begin
  result := public.record_my_gamification_action('LOGIN', null, '{}'::jsonb);
  if not coalesce((result ->> 'awarded')::boolean, false) then
    raise exception 'Login must be rewarded: %', result;
  end if;
end
$login$;

reset role;

do $games$
declare
  current_uid uuid := current_setting('request.jwt.claim.sub')::uuid;
  v_status text;
  v_progress integer;
  v_step integer;
  v_xp integer;
  v_count integer;
begin
  set constraints all immediate;
  set constraints all deferred;

  select status, progress, current_step into v_status, v_progress, v_step
  from public.user_quest_progress
  where user_id = current_uid and quest_id = '47810000-0000-4000-8000-000000000001';
  if v_status <> 'in_progress' or v_step <> 2 or v_progress <> 67 then
    raise exception 'Login then the word already found must validate 2 steps of 3: % % %', v_status, v_progress, v_step;
  end if;

  -- Duel perdu : il compte aussi, et termine la quête.
  perform public.gamification_award_xp_internal(current_uid, 'QUIZ_DUEL_LOSS', 5, 'test-duel-1', 'quiz_duel', null, 'Duel');
  set constraints all immediate;
  set constraints all deferred;

  select status, progress into v_status, v_progress
  from public.user_quest_progress
  where user_id = current_uid and quest_id = '47810000-0000-4000-8000-000000000001';
  if v_status <> 'completed' or v_progress <> 100 then
    raise exception 'A lost duel must complete the last step: % %', v_status, v_progress;
  end if;

  select status, progress, current_step into v_status, v_progress, v_step
  from public.user_quest_progress
  where user_id = current_uid and quest_id = '47810000-0000-4000-8000-000000000002';
  if v_status <> 'in_progress' or v_step <> 1 then
    raise exception 'The same duel must not count twice in one quest: % %', v_status, v_step;
  end if;

  -- Deux autres duels : l'étape 2 se termine au deuxième seulement.
  perform public.gamification_award_xp_internal(current_uid, 'QUIZ_DUEL_WIN', 15, 'test-duel-2', 'quiz_duel', null, 'Duel');
  set constraints all immediate;
  set constraints all deferred;
  select current_value into v_count
  from gamification_private.user_quest_step_progress
  where user_id = current_uid and step_id = '47811000-0000-4000-8000-000000000022';
  if v_count <> 1 then
    raise exception 'The second step must count one duel: %', v_count;
  end if;

  perform public.gamification_award_xp_internal(current_uid, 'QUIZ_DUEL_DRAW', 10, 'test-duel-3', 'quiz_duel', null, 'Duel');
  set constraints all immediate;
  set constraints all deferred;
  select status into v_status
  from public.user_quest_progress
  where user_id = current_uid and quest_id = '47810000-0000-4000-8000-000000000002';
  if v_status <> 'completed' then
    raise exception 'Three duels must complete the second quest: %', v_status;
  end if;

  -- Un quiz sans faute valide une étape « terminer un quiz ».
  perform public.gamification_award_xp_internal(current_uid, 'QUIZ_PERFECT', 40, 'test-quiz-1', 'quiz', null, 'Quiz');
  set constraints all immediate;
  set constraints all deferred;
  select status into v_status
  from public.user_quest_progress
  where user_id = current_uid and quest_id = '47810000-0000-4000-8000-000000000005';
  if v_status <> 'completed' then
    raise exception 'A perfect quiz must validate a quiz step: %', v_status;
  end if;

  -- Chaque quête est payée une seule fois, et le total du joueur suit l'historique.
  perform gamification_private.sync_quest_game_steps(current_uid);
  select count(*) into v_count
  from public.xp_history where user_id = current_uid and action = 'QUEST_COMPLETE';
  if v_count <> 3 then
    raise exception 'Each completed quest must be paid exactly once: %', v_count;
  end if;

  select total_xp into v_xp from public.gamification_data where user_id = current_uid;
  select sum(amount) into v_count
  from public.xp_history
  where user_id = current_uid and event_key not in ('test-word-old', 'test-word-during');
  if v_xp <> v_count then
    raise exception 'Player total must match the ledger: % vs %', v_xp, v_count;
  end if;

  -- Quête expirée, non attribuée ou publiée après le jeu : rien.
  select count(*) into v_count
  from gamification_private.user_quest_step_progress
  where quest_id in (
    '47810000-0000-4000-8000-000000000003',
    '47810000-0000-4000-8000-000000000004',
    '47810000-0000-4000-8000-000000000006'
  );
  if v_count <> 0 then
    raise exception 'Expired, unassigned or later-published quests must not progress: %', v_count;
  end if;
end
$games$;

do $catalog$
declare
  v_result jsonb;
begin
  if not gamification_private.quest_step_action_supported('QUIZ_DUEL')
     or not gamification_private.quest_step_action_supported('WORD_OF_WEEK')
     or not gamification_private.quest_step_action_supported('QUIZ_COMPLETE')
     or not gamification_private.quest_step_action_supported('LOGIN')
     or gamification_private.quest_step_action_supported('EVENT_CHECKIN')
     or gamification_private.quest_step_action_supported('UNKNOWN')
     or gamification_private.quest_step_action_supported(null) then
    raise exception 'Unexpected quest step catalog';
  end if;

  v_result := gamification_private.validate_lifecycle_entity('quest', '47810000-0000-4000-8000-000000000001');
  if not (v_result ->> 'valid')::boolean then
    raise exception 'A quest with game steps must be publishable: %', v_result;
  end if;

  update public.quest_steps set action_type = 'EVENT_CHECKIN'
  where id = '47811000-0000-4000-8000-000000000013';
  v_result := gamification_private.validate_lifecycle_entity('quest', '47810000-0000-4000-8000-000000000001');
  if (v_result ->> 'valid')::boolean then
    raise exception 'A step that can never progress must be refused';
  end if;
end
$catalog$;

do $security$
declare
  v_function regprocedure;
begin
  foreach v_function in array array[
    'gamification_private.sync_quest_game_steps(uuid)'::regprocedure,
    'gamification_private.quest_game_steps_after_xp()'::regprocedure,
    'gamification_private.quest_step_action_supported(text)'::regprocedure,
    'gamification_private.quest_step_game_actions(text)'::regprocedure,
    'gamification_private.validate_lifecycle_entity(text,uuid)'::regprocedure
  ] loop
    if has_function_privilege('anon', v_function, 'EXECUTE')
       or has_function_privilege('authenticated', v_function, 'EXECUTE') then
      raise exception '% must stay internal', v_function;
    end if;
  end loop;
end
$security$;

rollback;

select 'gamification_quest_game_steps_isolation_ok' as result;
