BEGIN;

CREATE FUNCTION public.valid_daily_schedule_times(p_times integer[])
RETURNS boolean LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT coalesce(array_ndims(p_times)=1 AND cardinality(p_times) IN (3,4)
    AND (SELECT count(DISTINCT t)=cardinality(p_times) AND bool_and(t BETWEEN 0 AND 1439)
      FROM unnest(p_times) t),false);
$$;
REVOKE ALL ON FUNCTION public.valid_daily_schedule_times(integer[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.valid_daily_schedule_times(integer[]) TO authenticated,service_role;

CREATE TABLE public.auto_schedule_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  daily_times integer[] NOT NULL DEFAULT '{1020,1080,1140,1200}'
    CHECK (public.valid_daily_schedule_times(daily_times))
);
ALTER TABLE public.auto_schedule_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.auto_schedule_settings FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.auto_schedule_settings TO authenticated;
GRANT ALL ON public.auto_schedule_settings TO service_role;
CREATE POLICY "Owners read daily schedule" ON public.auto_schedule_settings
  FOR SELECT TO authenticated USING ((SELECT auth.uid())=user_id);
CREATE POLICY "Owners create daily schedule" ON public.auto_schedule_settings
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid())=user_id);
CREATE POLICY "Owners update daily schedule" ON public.auto_schedule_settings
  FOR UPDATE TO authenticated USING ((SELECT auth.uid())=user_id) WITH CHECK ((SELECT auth.uid())=user_id);

CREATE INDEX scheduled_posts_owner_schedule ON public.scheduled_posts(user_id,scheduled_date);

-- Read-only preview. Existing posts count once, regardless of their number of networks.
-- Failed/uncertain publications keep their place until explicitly resolved by the owner.
CREATE FUNCTION public.preview_auto_schedule(p_count integer,p_times integer[],p_reserved timestamptz[] DEFAULT '{}')
RETURNS TABLE(scheduled_date timestamptz)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_owner uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF v_owner IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
  IF p_count IS NULL OR p_count NOT BETWEEN 1 AND 30 OR NOT public.valid_daily_schedule_times(p_times)
    OR p_reserved IS NULL OR cardinality(p_reserved)>30 OR array_position(p_reserved,NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'Invalid daily schedule' USING ERRCODE='22023';
  END IF;
  RETURN QUERY
  WITH occupied AS MATERIALIZED (
    SELECT p.scheduled_date AS at FROM public.scheduled_posts p
      WHERE p.user_id=v_owner AND p.scheduled_date >= (v_today::timestamp AT TIME ZONE 'America/Sao_Paulo')
    UNION ALL SELECT r FROM unnest(p_reserved) r
      WHERE r >= (v_today::timestamp AT TIME ZONE 'America/Sao_Paulo')
  ), tail AS (
    SELECT max(o.at) AS at FROM occupied o
  ), days AS (
    SELECT greatest(v_today,coalesce((tail.at AT TIME ZONE 'America/Sao_Paulo')::date,v_today))+n AS day,tail.at
    FROM tail CROSS JOIN generate_series(0,365) n
  ), candidates AS (
    SELECT (d.day::timestamp + t * interval '1 minute') AT TIME ZONE 'America/Sao_Paulo' AS at,
      cardinality(p_times)-(SELECT count(*) FROM occupied o
        WHERE (o.at AT TIME ZONE 'America/Sao_Paulo')::date=d.day) AS remaining
    FROM days d CROSS JOIN unnest(p_times) t
    WHERE ((d.day::timestamp+t*interval '1 minute') AT TIME ZONE 'America/Sao_Paulo') >= now()+interval '5 minutes'
      AND (d.at IS NULL OR ((d.day::timestamp+t*interval '1 minute') AT TIME ZONE 'America/Sao_Paulo') > d.at)
  ), ranked AS (
    SELECT c.at,c.remaining,row_number() OVER (PARTITION BY (c.at AT TIME ZONE 'America/Sao_Paulo')::date ORDER BY c.at) AS position
    FROM candidates c
  )
  SELECT r.at FROM ranked r WHERE r.position<=r.remaining ORDER BY r.at LIMIT p_count;
END;
$$;
REVOKE ALL ON FUNCTION public.preview_auto_schedule(integer,integer[],timestamptz[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.preview_auto_schedule(integer,integer[],timestamptz[]) TO authenticated;

-- Choose and insert the actual slot in one owner-scoped transaction, after upload.
-- A lost response is retried using the same post ID and returns the original slot.
CREATE FUNCTION public.save_auto_scheduled_post(p_draft jsonb,p_times integer[])
RETURNS TABLE(id uuid,scheduled_date timestamptz)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_owner uuid := auth.uid();
  v_post public.scheduled_posts;
  v_existing public.scheduled_posts;
  v_date timestamptz;
BEGIN
  IF v_owner IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
  IF jsonb_typeof(p_draft) IS DISTINCT FROM 'object' OR octet_length(p_draft::text)>40000
    OR NOT public.valid_daily_schedule_times(p_times) THEN
    RAISE EXCEPTION 'Invalid daily schedule' USING ERRCODE='22023';
  END IF;
  v_post := jsonb_populate_record(NULL::public.scheduled_posts,p_draft);
  IF v_post.user_id IS DISTINCT FROM v_owner THEN RAISE EXCEPTION 'Owner mismatch' USING ERRCODE='42501'; END IF;
  IF v_post.id IS NULL OR v_post.media_type IS DISTINCT FROM 'video'
    OR v_post.title IS NULL OR length(btrim(v_post.title)) NOT BETWEEN 1 AND 100
    OR v_post.platforms IS NULL OR cardinality(v_post.platforms) NOT BETWEEN 1 AND 3
    OR NOT (v_post.platforms <@ ARRAY['facebook','instagram','youtube']::text[])
    OR array_position(v_post.platforms,NULL) IS NOT NULL
    OR ('youtube'=ANY(v_post.platforms) AND v_post.youtube_made_for_kids IS NULL) THEN
    RAISE EXCEPTION 'Invalid publication draft' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('socialhub-auto-schedule:'||v_owner::text,0));
  SELECT p.* INTO v_existing FROM public.scheduled_posts p WHERE p.id=v_post.id AND p.user_id=v_owner;
  IF FOUND THEN
    IF ROW(v_existing.video_file_url,v_existing.video_name,v_existing.title,v_existing.description,v_existing.platforms,
      v_existing.media_type,v_existing.media_urls,v_existing.youtube_privacy,v_existing.youtube_made_for_kids,v_existing.video_id)
      IS DISTINCT FROM ROW(v_post.video_file_url,v_post.video_name,v_post.title,v_post.description,v_post.platforms,
      v_post.media_type,v_post.media_urls,v_post.youtube_privacy,v_post.youtube_made_for_kids,v_post.video_id) THEN
      RAISE EXCEPTION 'Draft ID conflict' USING ERRCODE='23505';
    END IF;
    RETURN QUERY SELECT v_existing.id,v_existing.scheduled_date;
    RETURN;
  END IF;
  SELECT s.scheduled_date INTO v_date FROM public.preview_auto_schedule(1,p_times) s;
  IF v_date IS NULL THEN RAISE EXCEPTION 'No available schedule slot'; END IF;
  INSERT INTO public.scheduled_posts(id,user_id,video_id,video_file_url,video_name,title,description,platforms,
    scheduled_date,media_urls,media_type,youtube_privacy,youtube_made_for_kids)
  VALUES(v_post.id,v_owner,v_post.video_id,v_post.video_file_url,v_post.video_name,v_post.title,v_post.description,
    v_post.platforms,v_date,v_post.media_urls,v_post.media_type,v_post.youtube_privacy,v_post.youtube_made_for_kids);
  RETURN QUERY SELECT v_post.id,v_date;
END;
$$;
REVOKE ALL ON FUNCTION public.save_auto_scheduled_post(jsonb,integer[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_auto_scheduled_post(jsonb,integer[]) TO authenticated;

COMMIT;
