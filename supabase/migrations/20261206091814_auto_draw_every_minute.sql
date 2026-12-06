-- Автожеребьёвка раз в минуту вместо раза в 5 минут: в назначенное время пары появляются почти сразу.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from cron.job where jobname = 'auto-draw') then
    perform cron.alter_job((select jobid from cron.job where jobname = 'auto-draw'), schedule := '* * * * *');
  end if;
end $$;
