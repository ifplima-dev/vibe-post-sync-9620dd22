-- Apply ONLY to the new, empty, independent SocialHub staging project.
BEGIN;

ALTER TABLE public.scheduled_posts ADD COLUMN platform_results jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Explicit API grants: new projects may not grant access to SQL-created tables automatically.
REVOKE ALL ON public.profiles, public.videos, public.scheduled_posts,
  public.comments, public.video_stats, public.ai_caption_settings FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles, public.videos,
  public.scheduled_posts, public.comments, public.ai_caption_settings TO authenticated;
GRANT SELECT ON public.video_stats TO authenticated;
GRANT ALL ON public.profiles, public.videos, public.scheduled_posts, public.comments,
  public.video_stats, public.ai_caption_settings TO service_role;

CREATE TABLE public.oauth_states (
  state_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('instagram','facebook','youtube','tiktok')),
  redirect_uri text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.oauth_states ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.oauth_states FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.oauth_states TO service_role;
CREATE INDEX oauth_states_expiration ON public.oauth_states(expires_at);

-- REVOKE(column) does not override an existing table-level SELECT grant.
-- Keep OAuth tokens server-only and connection metadata readable under existing RLS.
REVOKE ALL ON public.connected_accounts FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, user_id, platform, platform_username, is_connected, connected_at,
  created_at, page_id, instagram_account_id, token_expires_at)
  ON public.connected_accounts TO authenticated;
GRANT ALL ON public.connected_accounts TO service_role;

-- A foreign key alone doesn't ensure the referenced video belongs to this user.
DROP POLICY "Users can insert their own scheduled posts" ON public.scheduled_posts;
DROP POLICY "Users can update their own scheduled posts" ON public.scheduled_posts;
CREATE POLICY "Users can insert their own scheduled posts" ON public.scheduled_posts
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND
    (video_id IS NULL OR EXISTS (SELECT 1 FROM public.videos v WHERE v.id = video_id AND v.user_id = auth.uid())));
CREATE POLICY "Users can update their own scheduled posts" ON public.scheduled_posts
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id AND
    (video_id IS NULL OR EXISTS (SELECT 1 FROM public.videos v WHERE v.id = video_id AND v.user_id = auth.uid())));

-- Guard the current public-URL storage contract; do not make the bucket private
-- until publishers can issue signed URLs with enough lifetime for provider pulls.
DROP POLICY "Users can delete their own videos" ON storage.objects;
CREATE POLICY "Users can delete unreferenced own media" ON storage.objects
  FOR DELETE TO authenticated USING (
    bucket_id = 'videos' AND auth.uid()::text = (storage.foldername(name))[1]
    AND NOT EXISTS (
      SELECT 1 FROM public.scheduled_posts p
      WHERE p.user_id = auth.uid() AND p.status IN ('scheduled','publishing','failed')
      AND (
        split_part(split_part(p.video_file_url, '/storage/v1/object/public/videos/', 2), '?', 1) = name
        OR EXISTS (SELECT 1 FROM unnest(p.media_urls) AS media(url)
          WHERE split_part(split_part(media.url, '/storage/v1/object/public/videos/', 2), '?', 1) = name)
      )
    )
  );

COMMIT;
