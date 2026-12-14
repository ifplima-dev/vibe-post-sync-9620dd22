-- Read-only inventory of SocialHub only. Never prints tokens, users or media URLs.
-- Run through the authorized SocialHub SQL console before choosing backup/rebuild.
BEGIN READ ONLY;
SELECT 'profiles' AS resource, count(*) AS rows FROM public.profiles
UNION ALL SELECT 'connected_accounts', count(*) FROM public.connected_accounts
UNION ALL SELECT 'videos', count(*) FROM public.videos
UNION ALL SELECT 'scheduled_posts', count(*) FROM public.scheduled_posts
UNION ALL SELECT 'video_stats', count(*) FROM public.video_stats
UNION ALL SELECT 'comments', count(*) FROM public.comments
UNION ALL SELECT 'ai_caption_settings', count(*) FROM public.ai_caption_settings;
SELECT platform, is_connected, count(*) AS accounts,
  count(*) FILTER (WHERE token_expires_at < now()) AS expired
FROM public.connected_accounts GROUP BY platform, is_connected;
SELECT status, count(*) AS posts FROM public.scheduled_posts GROUP BY status;
SELECT bucket_id, count(*) AS objects,
  sum(CASE WHEN metadata->>'size' ~ '^[0-9]+$' THEN (metadata->>'size')::bigint ELSE 0 END) AS total_bytes
FROM storage.objects WHERE bucket_id = 'videos' GROUP BY bucket_id;
SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') AS cron_schema_present;
-- Review only confirmed SocialHub cron jobs separately; never print their command/secrets.
ROLLBACK;
