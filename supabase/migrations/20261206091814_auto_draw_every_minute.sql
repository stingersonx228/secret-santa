-- Автожеребьёвка раз в минуту вместо раза в 5 минут: в назначенное время пары появляются почти сразу.
-- Через execute: на локальном стенде pg_cron нет, и статическая ссылка на cron.job не прошла бы разбор.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $q$
      select cron.alter_job(jobid, schedule := '* * * * *') from cron.job where jobname = 'auto-draw'
    $q$;
  end if;
end $$;
