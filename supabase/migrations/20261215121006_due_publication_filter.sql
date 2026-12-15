BEGIN;
CREATE FUNCTION public.list_due_publications(p_owner uuid DEFAULT NULL,p_limit integer DEFAULT 6)
RETURNS TABLE(id uuid,user_id uuid) LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
  SELECT p.id,p.user_id FROM public.scheduled_posts p
  WHERE p.status IN ('scheduled','publishing') AND p.scheduled_date<=now() AND (p_owner IS NULL OR p.user_id=p_owner)
    AND(
      EXISTS(SELECT 1 FROM unnest(p.platforms) destination WHERE NOT EXISTS(
        SELECT 1 FROM public.publication_jobs j WHERE j.user_id=p.user_id AND j.request_key=p.id::text AND j.platform=destination))
      OR EXISTS(SELECT 1 FROM public.publication_jobs j WHERE j.user_id=p.user_id AND j.request_key=p.id::text AND j.status='processing'
        AND (j.provider_state->>'nextCheckAt' IS NULL OR (j.provider_state->>'nextCheckAt')::timestamptz<=now()))
      OR NOT EXISTS(SELECT 1 FROM public.publication_jobs j WHERE j.user_id=p.user_id AND j.request_key=p.id::text AND j.status='processing')
    )
  ORDER BY p.last_attempt_at NULLS FIRST,p.scheduled_date LIMIT greatest(1,least(coalesce(p_limit,6),6));
$$;
REVOKE ALL ON FUNCTION public.list_due_publications(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.list_due_publications(uuid,integer) TO service_role;
SELECT cron.alter_job((SELECT jobid FROM cron.job WHERE jobname='socialhub-publication-worker'),command:=$job$
  SELECT net.http_post(
    url:='https://vdlqirqbwlyydpqncysd.supabase.co/functions/v1/process-scheduled-posts',
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='socialhub_publication_cron')),
    body:='{}'::jsonb,timeout_milliseconds:=85000)
  WHERE EXISTS(SELECT 1 FROM public.list_due_publications(NULL,1))
    AND NOT EXISTS(SELECT 1 FROM public.publication_scheduler_lock WHERE lease_until>now());
$job$);
COMMIT;
