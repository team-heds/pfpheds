\set ON_ERROR_STOP on

begin;

insert into auth.users (
  id, instance_id, email, encrypted_password, email_confirmed_at,
  created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
  is_super_admin, role, aud
)
values
  ('64200000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'teacher.corrected.642@example.invalid', crypt('test-only', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}', '{}', false, 'authenticated', 'authenticated'),
  ('64200000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000000', 'other.teacher.642@example.invalid', crypt('test-only', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}', '{}', false, 'authenticated', 'authenticated');

insert into public.user_profiles (user_id, email, display_name, role, is_active, permissions)
values
  ('64200000-0000-4000-8000-000000000001', 'teacher.corrected.642@example.invalid', 'Teacher Corrected 642', 'EnseignantSoins', true, '[]'),
  ('64200000-0000-4000-8000-000000000002', 'other.teacher.642@example.invalid', 'Other Teacher 642', 'EnseignantSoins', true, '[]')
on conflict (user_id) do update
set email = excluded.email,
    display_name = excluded.display_name,
    role = excluded.role,
    is_active = excluded.is_active,
    permissions = excluded.permissions;

-- Insert a slot with a misspelled variant that will be corrected
insert into public.planning_time_slots (
  id, class_code, week_number, day, day_index, module_code,
  course_title, teachers, room, start_time, end_time, activity_type
)
values
  (9642001, 'BAC99', 40, 'lundi', 0, 'SI-642', 'Corrected Variant Slot', array['Teatcher Corrected'], 'A1', '08:00', '09:30', 'Cours'),
  (9642002, 'BAC99', 10, 'mardi', 1, 'SI-642', 'Other Teacher Slot', array['Other Teacher 642'], 'A2', '10:00', '10:45', 'Atelier');

-- Insert a correction mapping the misspelled variant to the correct teacher
insert into public.planning_teacher_corrections (raw_variant, user_id, confidence, validated_by, validated_at, notes)
values
  ('Teatcher Corrected', '64200000-0000-4000-8000-000000000001', 'high', 'test-admin', now(), 'Typo correction: Teatcher -> Teacher');

select set_config('request.jwt.claim.sub', '64200000-0000-4000-8000-000000000001', true);
set local role authenticated;

do $test_validated_correction$
declare
  v_rows integer;
  v_slot_id integer;
begin
  -- Teacher should see their own slot via the validated correction
  select count(*) into v_rows from public.get_my_si_workload_slots();
  if v_rows <> 1 then raise exception 'corrected teacher expected one slot, got %', v_rows; end if;

  select id into v_slot_id from public.get_my_si_workload_slots();
  if v_slot_id <> 9642001 then raise exception 'corrected teacher did not receive corrected slot ID %', v_slot_id; end if;
end
$test_validated_correction$;

reset role;

-- Test: Unvalidated correction should NOT show up
-- First, insert a second correction that is NOT validated
insert into public.planning_teacher_corrections (raw_variant, user_id, confidence, validated_by, validated_at, notes)
values
  ('Unvalidated Variant', '64200000-0000-4000-8000-000000000001', 'medium', null, null, 'Not yet validated');

insert into public.planning_time_slots (id, class_code, week_number, day, day_index, module_code, course_title, teachers, room, start_time, end_time, activity_type)
values (9642003, 'BAC99', 11, 'mercredi', 2, 'SI-642', 'Unvalidated Slot', array['Unvalidated Variant'], 'A3', '11:00', '12:30', 'Cours');

select set_config('request.jwt.claim.sub', '64200000-0000-4000-8000-000000000001', true);
set local role authenticated;

do $test_unvalidated_correction$
declare
  v_rows integer;
begin
  -- Teacher should still see only 1 slot (not the unvalidated one)
  select count(*) into v_rows from public.get_my_si_workload_slots();
  if v_rows <> 1 then raise exception 'unvalidated correction should not appear, but got % slots', v_rows; end if;

  if exists (select 1 from public.get_my_si_workload_slots() where id = 9642003) then
    raise exception 'unvalidated correction incorrectly exposed slot 9642003';
  end if;
end
$test_unvalidated_correction$;

reset role;

-- Test: Another teacher should not see these slots
select set_config('request.jwt.claim.sub', '64200000-0000-4000-8000-000000000002', true);
set local role authenticated;

do $test_other_teacher_isolation$
declare
  v_rows integer;
begin
  select count(*) into v_rows from public.get_my_si_workload_slots();
  if v_rows <> 1 then raise exception 'other teacher expected only their own slot, got %', v_rows; end if;

  if exists (select 1 from public.get_my_si_workload_slots() where id = 9642001) then
    raise exception 'other teacher should not see corrected slot 9642001';
  end if;

  if exists (select 1 from public.get_my_si_workload_slots() where id = 9642003) then
    raise exception 'other teacher should not see unvalidated slot 9642003';
  end if;
end
$test_other_teacher_isolation$;

rollback;
