-- Planificateur du jobmatching : chaque nuit à 3 h 15, efface les offres échues depuis plus
-- de 90 jours et les offres refusées ou retirées depuis plus de 90 jours, avec leurs
-- candidatures et favoris (suppression en cascade, migration 20261221130000_jobmatching_offers.sql).
-- Les offres échues disparaissent déjà de la page publique dès le lendemain de leur date limite.
--
-- À exécuter dans la base qui héberge pg_cron (cron.database_name, « postgres ») :
--   prod : psql -d postgres -v target_db=postgres -f install-jobmatching-scheduler.sql
--   test : psql -d postgres -v target_db=staging  -f install-jobmatching-scheduler.sql
-- Relançable : la tâche existante est remplacée.

\set ON_ERROR_STOP on
create extension if not exists pg_cron;

select set_config('jobmatching.scheduler_target', :'target_db', false);

do $$
declare
  v_job bigint;
begin
  select jobid into v_job from cron.job where jobname = 'jobmatching-purge';
  if v_job is not null then
    perform cron.unschedule(v_job);
  end if;

  perform cron.schedule_in_database(
    'jobmatching-purge',
    '15 3 * * *',
    $job$delete from public.jobmatching_offers o
      where o.deadline < (now() at time zone 'Europe/Zurich')::date - 90
         or (o.status in ('rejected', 'archived') and o.updated_at < now() - interval '90 days')$job$,
    current_setting('jobmatching.scheduler_target'),
    null,
    true
  );
end;
$$;

select jobname, schedule, database, active from cron.job where jobname = 'jobmatching-purge';
