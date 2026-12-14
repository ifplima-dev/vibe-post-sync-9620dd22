-- Remove inherited default grants before granting only the intended client API access.
-- RLS remains enabled; statistics stay writable only by the service role.
BEGIN;

REVOKE ALL ON public.profiles, public.videos, public.scheduled_posts,
  public.comments, public.video_stats, public.ai_caption_settings FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles, public.videos,
  public.scheduled_posts, public.comments, public.ai_caption_settings TO authenticated;
GRANT SELECT ON public.video_stats TO authenticated;

COMMIT;
