BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

CREATE TABLE public.publication_quota_slots(
  job_id uuid PRIMARY KEY REFERENCES public.publication_jobs(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK(platform IN ('facebook','instagram','youtube')),
  destination text NOT NULL,
  reserved_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours'
);
ALTER TABLE public.publication_quota_slots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.publication_quota_slots FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.publication_quota_slots TO service_role;
CREATE INDEX publication_quota_destination ON public.publication_quota_slots(platform,destination,expires_at);

CREATE FUNCTION public.reserve_publication_quota(p_job uuid,p_user uuid,p_platform text,p_destination text,p_limit integer,p_usage integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE active_count integer;pending_count integer;retry_at timestamptz;daily_start timestamptz;cap integer;
BEGIN
  IF p_platform NOT IN ('facebook','instagram','youtube') OR p_usage<0 OR p_limit<1 OR p_limit>1000 OR
    NOT EXISTS(SELECT 1 FROM public.publication_jobs WHERE id=p_job AND user_id=p_user AND platform=p_platform AND lease_until>now()) THEN
    RAISE EXCEPTION 'Invalid publication quota request';
  END IF;
  cap:=CASE p_platform WHEN 'facebook' THEN least(p_limit,30) WHEN 'youtube' THEN least(p_limit,100) ELSE least(p_limit,100) END;
  PERFORM pg_advisory_xact_lock(hashtextextended('socialhub-quota-'||p_platform||CASE WHEN p_platform='youtube' THEN '' ELSE p_destination END,0));
  IF EXISTS(SELECT 1 FROM public.publication_quota_slots WHERE job_id=p_job) THEN RETURN jsonb_build_object('allowed',true);END IF;
  daily_start:=date_trunc('day',now() AT TIME ZONE 'America/Los_Angeles') AT TIME ZONE 'America/Los_Angeles';
  SELECT count(*),count(*) FILTER(WHERE j.status<>'published'),min(s.expires_at) INTO active_count,pending_count,retry_at
  FROM public.publication_quota_slots s JOIN public.publication_jobs j ON j.id=s.job_id
  WHERE s.platform=p_platform AND (p_platform='youtube' OR s.destination=p_destination)
    AND CASE WHEN p_platform='youtube' THEN s.reserved_at>=daily_start ELSE s.expires_at>now() END;
  IF greatest(active_count,p_usage+pending_count)>=cap THEN
    IF p_platform='youtube' THEN retry_at:=(date_trunc('day',now() AT TIME ZONE 'America/Los_Angeles')+interval '1 day') AT TIME ZONE 'America/Los_Angeles';
    ELSE retry_at:=CASE WHEN p_usage+pending_count>=cap THEN now()+interval '1 hour' ELSE coalesce(retry_at,now()+interval '1 hour') END;END IF;
    RETURN jsonb_build_object('allowed',false,'retryAt',retry_at);
  END IF;
  INSERT INTO public.publication_quota_slots(job_id,platform,destination) VALUES(p_job,p_platform,p_destination);
  RETURN jsonb_build_object('allowed',true);
END $$;
REVOKE ALL ON FUNCTION public.reserve_publication_quota(uuid,uuid,text,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_publication_quota(uuid,uuid,text,text,integer,integer) TO service_role;

CREATE FUNCTION public.confirm_publication_quota() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  IF NEW.status='published' AND OLD.status<>'published' THEN
    UPDATE public.publication_quota_slots SET expires_at=now()+interval '24 hours' WHERE job_id=NEW.id AND platform<>'youtube';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.confirm_publication_quota() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER publication_quota_confirmation AFTER UPDATE OF status ON public.publication_jobs
  FOR EACH ROW EXECUTE FUNCTION public.confirm_publication_quota();

CREATE TABLE public.publication_scheduler_lock(id boolean PRIMARY KEY DEFAULT true CHECK(id),lease_owner uuid,lease_until timestamptz);
INSERT INTO public.publication_scheduler_lock(id) VALUES(true);
ALTER TABLE public.publication_scheduler_lock ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.publication_scheduler_lock FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.publication_scheduler_lock TO service_role;
CREATE FUNCTION public.claim_publication_tick(p_owner uuid) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
  WITH claimed AS(UPDATE public.publication_scheduler_lock SET lease_owner=p_owner,lease_until=now()+interval '90 seconds'
    WHERE id AND (lease_until IS NULL OR lease_until<now()) RETURNING id) SELECT EXISTS(SELECT 1 FROM claimed);
$$;
CREATE FUNCTION public.release_publication_tick(p_owner uuid) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
  UPDATE public.publication_scheduler_lock SET lease_owner=NULL,lease_until=NULL WHERE id AND lease_owner=p_owner;
$$;
REVOKE ALL ON FUNCTION public.claim_publication_tick(uuid),public.release_publication_tick(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_publication_tick(uuid),public.release_publication_tick(uuid) TO service_role;

CREATE FUNCTION public.socialhub_storage_usage_bytes() RETURNS bigint LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
  SELECT coalesce(sum((metadata->>'size')::bigint),0)::bigint FROM storage.objects;
$$;
REVOKE ALL ON FUNCTION public.socialhub_storage_usage_bytes() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.socialhub_storage_usage_bytes() TO service_role;

-- The plaintext stays in Vault. Edge Functions receive only its SHA-256 verifier.
DO $$ BEGIN
  IF NOT EXISTS(SELECT 1 FROM vault.secrets WHERE name='socialhub_publication_cron') THEN
    PERFORM vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'socialhub_publication_cron','Dedicated SocialHub scheduler credential');
  END IF;
END $$;
SELECT cron.schedule('socialhub-publication-worker','10 seconds',$job$
  SELECT net.http_post(
    url:='https://vdlqirqbwlyydpqncysd.supabase.co/functions/v1/process-scheduled-posts',
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='socialhub_publication_cron')),
    body:='{}'::jsonb,timeout_milliseconds:=85000)
  WHERE EXISTS(SELECT 1 FROM public.scheduled_posts WHERE status IN ('scheduled','publishing') AND scheduled_date<=now())
    AND NOT EXISTS(SELECT 1 FROM public.publication_scheduler_lock WHERE lease_until>now());
$job$);
-- Release only after deployment, authentication checks and configuration are verified.
SELECT cron.alter_job((SELECT jobid FROM cron.job WHERE jobname='socialhub-publication-worker'),active:=false);
REVOKE ALL ON net.http_request_queue FROM PUBLIC,anon,authenticated;
COMMIT;
