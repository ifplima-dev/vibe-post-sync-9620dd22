BEGIN;
CREATE TABLE public.r2_uploads (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  object_key text NOT NULL UNIQUE,
  file_name text NOT NULL,
  content_type text NOT NULL,
  byte_size bigint NOT NULL CHECK(byte_size BETWEEN 1 AND 209715200),
  created_at timestamptz NOT NULL DEFAULT now(),
  uploaded_at timestamptz
);
ALTER TABLE public.r2_uploads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.r2_uploads FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.r2_uploads TO authenticated;
GRANT ALL ON public.r2_uploads TO service_role;
CREATE POLICY "Owners read original video uploads" ON public.r2_uploads
  FOR SELECT TO authenticated USING ((SELECT auth.uid())=user_id);
CREATE INDEX r2_uploads_owner ON public.r2_uploads(user_id);

-- Service-only reservations are retained, including incomplete uploads, until
-- a verified administrative cleanup. Clients cannot reclaim capacity or forge completion.
CREATE FUNCTION public.reserve_r2_upload(p_owner uuid,p_id uuid,p_name text,p_type text,p_size bigint,p_extension text)
RETURNS SETOF public.r2_uploads LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_existing public.r2_uploads; v_used bigint;
BEGIN
  IF p_owner IS NULL OR p_id IS NULL OR p_size IS NULL OR p_size NOT BETWEEN 1 AND 209715200
    OR p_name IS NULL OR length(p_name) NOT BETWEEN 1 AND 255 OR p_type IS NULL OR p_type !~ '^video/[a-zA-Z0-9.+-]+$'
    OR p_extension IS NULL OR p_extension !~ '^[a-z0-9]{1,8}$' THEN
    RAISE EXCEPTION 'Invalid media reservation' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('socialhub-r2:'||p_owner::text,0));
  SELECT * INTO v_existing FROM public.r2_uploads WHERE id=p_id;
  IF FOUND THEN
    IF ROW(v_existing.user_id,v_existing.file_name,v_existing.content_type,v_existing.byte_size,v_existing.object_key)
      IS DISTINCT FROM ROW(p_owner,p_name,p_type,p_size,'videos/'||p_owner::text||'/'||p_id::text||'.'||p_extension) THEN
      RAISE EXCEPTION 'Media ID conflict' USING ERRCODE='23505';
    END IF;
    RETURN NEXT v_existing;RETURN;
  END IF;
  SELECT coalesce(sum(byte_size),0) INTO v_used FROM public.r2_uploads WHERE user_id=p_owner;
  IF v_used+p_size>9000000000 THEN RAISE EXCEPTION 'Media storage budget exceeded' USING ERRCODE='P0001'; END IF;
  RETURN QUERY INSERT INTO public.r2_uploads(id,user_id,object_key,file_name,content_type,byte_size)
    VALUES(p_id,p_owner,'videos/'||p_owner::text||'/'||p_id::text||'.'||p_extension,p_name,p_type,p_size) RETURNING *;
END; $$;
REVOKE ALL ON FUNCTION public.reserve_r2_upload(uuid,uuid,text,text,bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_r2_upload(uuid,uuid,text,text,bigint,text) TO service_role;

CREATE FUNCTION public.r2_storage_usage_bytes(p_owner uuid) RETURNS bigint
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT coalesce(sum(byte_size),0)::bigint FROM public.r2_uploads WHERE user_id=p_owner;
$$;
REVOKE ALL ON FUNCTION public.r2_storage_usage_bytes(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.r2_storage_usage_bytes(uuid) TO service_role;
COMMIT;
