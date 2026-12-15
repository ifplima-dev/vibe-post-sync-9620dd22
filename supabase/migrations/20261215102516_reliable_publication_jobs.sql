BEGIN;

CREATE TABLE public.publication_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('facebook','instagram','youtube')),
  request_key text NOT NULL CHECK (length(request_key) BETWEEN 1 AND 100),
  payload_hash text NOT NULL CHECK (payload_hash ~ '^[a-f0-9]{64}$'),
  request_payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing','published','failed','uncertain','cancelled')),
  phase text NOT NULL DEFAULT 'new',
  provider_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  pending_action text,
  external_id text,
  error_code text,
  retryable boolean NOT NULL DEFAULT false,
  lease_owner uuid,
  lease_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, platform, request_key)
);
ALTER TABLE public.publication_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.publication_jobs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.publication_jobs TO service_role;
-- Resumable upload URLs and provider state may contain credentials. Never expose them.
GRANT SELECT (id,user_id,platform,request_key,status,phase,external_id,error_code,retryable,created_at,updated_at)
  ON public.publication_jobs TO authenticated;
CREATE POLICY "Owners read publication receipts" ON public.publication_jobs
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE INDEX publication_jobs_work ON public.publication_jobs(status,lease_until);

CREATE FUNCTION public.claim_publication_job(p_id uuid,p_user_id uuid,p_lease uuid)
RETURNS SETOF public.publication_jobs
LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  UPDATE public.publication_jobs SET lease_owner=p_lease,
    lease_until=now()+interval '90 seconds',updated_at=now()
  WHERE id=p_id AND user_id=p_user_id AND (lease_until IS NULL OR lease_until<now())
  RETURNING *;
$$;
REVOKE ALL ON FUNCTION public.claim_publication_job(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_publication_job(uuid,uuid,uuid) TO service_role;

ALTER TABLE public.scheduled_posts ADD COLUMN youtube_privacy text NOT NULL DEFAULT 'private'
  CHECK (youtube_privacy IN ('private','unlisted','public'));
ALTER TABLE public.scheduled_posts ADD COLUMN youtube_made_for_kids boolean;
ALTER TABLE public.scheduled_posts ADD COLUMN last_attempt_at timestamptz;

-- Clients may edit drafts, but cannot forge provider receipts or mark a post published.
REVOKE INSERT,UPDATE ON public.scheduled_posts FROM authenticated;
GRANT INSERT (id,user_id,video_id,video_file_url,video_name,title,description,platforms,scheduled_date,
  media_urls,media_type,youtube_privacy,youtube_made_for_kids) ON public.scheduled_posts TO authenticated;
GRANT UPDATE (title,description,platforms,scheduled_date,media_urls,media_type,
  youtube_privacy,youtube_made_for_kids) ON public.scheduled_posts TO authenticated;
DROP POLICY "Users can update their own scheduled posts" ON public.scheduled_posts;
CREATE POLICY "Owners edit unstarted scheduled posts" ON public.scheduled_posts
  FOR UPDATE TO authenticated USING (
    (SELECT auth.uid())=user_id AND status IN ('scheduled','failed') AND NOT EXISTS (
      SELECT 1 FROM public.publication_jobs j WHERE j.user_id=(SELECT auth.uid()) AND j.request_key=scheduled_posts.id::text
    )
  ) WITH CHECK ((SELECT auth.uid())=user_id AND status IN ('scheduled','failed'));
DROP POLICY "Users can delete their own scheduled posts" ON public.scheduled_posts;
CREATE POLICY "Owners delete unstarted scheduled posts" ON public.scheduled_posts
  FOR DELETE TO authenticated USING (
    (SELECT auth.uid())=user_id AND status='scheduled' AND NOT EXISTS (
      SELECT 1 FROM public.publication_jobs j WHERE j.user_id=(SELECT auth.uid()) AND j.request_key=scheduled_posts.id::text
    )
  );

COMMIT;
