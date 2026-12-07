-- Development review only. Apply only to the confirmed production feedback project after explicit approval.
-- Existing feedback and rate-limit records older than 30 days will be permanently deleted
-- when the scheduled job runs. Do not apply before backup/retention review.
-- Run with the database owner in Supabase SQL Editor after verifying pg_cron availability.
create extension if not exists pg_cron;
-- Avoid adding public RPCs or changing RLS/grants.
select cron.schedule(
  'land-feedback-retention-30d',
  '0 18 * * *',
  $job$
    delete from public.feedback where created_at <= now() - interval '30 days';
    delete from public.feedback_limits where window_start <= now() - interval '30 days';
  $job$
);
-- 18:00 UTC = 03:00 KST next day. Verify cron.job and cron.job_run_details after activation.
-- GA4 and third-party advertising data are not covered by this database job.
