-- KRONOS v2 — Phase 1 Hardening Migration
-- Addresses PR #9 review findings:
--   - Composite FK keeping document_chunks.collection_id in sync with documents
--   - Explicit minimal GRANTs for authenticated & service_role on v2 tables
--   - HNSW bounded vector_top_k + nullable p_query_embedding default in search_document_chunks_rrf
--   - Fresh clock_timestamp() after FOR UPDATE in record_pin_failure
--   - Atomic lock-checked boolean return in reset_pin_failures
--   - AFTER INSERT trigger on auth.users & idempotent backfill for all existing auth.users

-- ============================================================================
-- 1. Keep document_chunks.collection_id & owner_id consistent with documents
-- ============================================================================
ALTER TABLE public.documents
  ADD CONSTRAINT documents_id_collection_owner_unique UNIQUE (id, collection_id, owner_id);

ALTER TABLE public.document_chunks
  DROP CONSTRAINT IF EXISTS document_chunks_document_id_fkey;

ALTER TABLE public.document_chunks
  ADD CONSTRAINT document_chunks_doc_collection_owner_fkey
  FOREIGN KEY (document_id, collection_id, owner_id)
  REFERENCES public.documents (id, collection_id, owner_id)
  ON UPDATE CASCADE
  ON DELETE CASCADE;

-- ============================================================================
-- 2. Explicit Table Privileges (protected by RLS policies)
-- ============================================================================
REVOKE ALL ON public.knowledge_collections FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.documents FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.document_chunks FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.user_memories FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.vault_items FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.chat_sessions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.chat_messages FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.knowledge_collections,
  public.documents,
  public.document_chunks,
  public.user_memories,
  public.vault_items,
  public.chat_sessions,
  public.chat_messages
TO authenticated;

GRANT ALL ON
  public.knowledge_collections,
  public.documents,
  public.document_chunks,
  public.user_memories,
  public.vault_items,
  public.chat_sessions,
  public.chat_messages
TO service_role;

-- ============================================================================
-- 3. Bounded HNSW Top-K in search_document_chunks_rrf + nullable embedding default
-- ============================================================================
CREATE OR REPLACE FUNCTION public.search_document_chunks_rrf(
  p_query text,
  p_query_embedding extensions.vector(1536) DEFAULT NULL,
  p_collection_slugs text[] DEFAULT NULL,
  p_limit integer DEFAULT 12,
  p_rrf_k integer DEFAULT 60
)
RETURNS TABLE (
  chunk_id uuid,
  document_id uuid,
  collection_slug text,
  document_title text,
  doc_type text,
  doc_date date,
  page_number integer,
  context_header text,
  content text,
  rrf_score double precision
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH params AS (
    SELECT
      LEAST(GREATEST(COALESCE(p_limit, 12), 1), 50) AS max_rows,
      GREATEST(COALESCE(p_rrf_k, 60), 1) AS rrf_k,
      NULLIF(trim(COALESCE(p_query, '')), '') AS clean_query,
      (SELECT auth.uid()) AS current_uid
  ),
  fts_query AS (
    SELECT
      CASE
        WHEN p.clean_query IS NULL THEN NULL::tsquery
        ELSE websearch_to_tsquery('simple', public.immutable_unaccent(p.clean_query))
      END AS tsq
    FROM params p
  ),
  vector_top_k AS (
    SELECT
      dc.id AS chunk_id,
      dc.created_at,
      dc.embedding operator(extensions.<=>) p_query_embedding AS distance
    FROM public.document_chunks dc
    INNER JOIN public.knowledge_collections kc ON kc.id = dc.collection_id
    CROSS JOIN params p
    WHERE p_query_embedding IS NOT NULL
      AND dc.embedding IS NOT NULL
      AND dc.owner_id = p.current_uid
      AND kc.owner_id = p.current_uid
      AND (p_collection_slugs IS NULL OR kc.slug = ANY(p_collection_slugs))
    ORDER BY dc.embedding operator(extensions.<=>) p_query_embedding ASC
    LIMIT (SELECT p.max_rows * 4 FROM params p)
  ),
  vector_hits AS (
    SELECT
      vt.chunk_id,
      ROW_NUMBER() OVER (ORDER BY vt.distance ASC, vt.created_at DESC) AS rank_pos
    FROM vector_top_k vt
  ),
  fts_top_k AS (
    SELECT
      dc.id AS chunk_id,
      dc.created_at,
      ts_rank_cd(dc.fts, fq.tsq) AS fts_rank
    FROM public.document_chunks dc
    INNER JOIN public.knowledge_collections kc ON kc.id = dc.collection_id
    CROSS JOIN params p
    CROSS JOIN fts_query fq
    WHERE fq.tsq IS NOT NULL
      AND dc.fts @@ fq.tsq
      AND dc.owner_id = p.current_uid
      AND kc.owner_id = p.current_uid
      AND (p_collection_slugs IS NULL OR kc.slug = ANY(p_collection_slugs))
    ORDER BY ts_rank_cd(dc.fts, fq.tsq) DESC, dc.created_at DESC
    LIMIT (SELECT p.max_rows * 4 FROM params p)
  ),
  fts_hits AS (
    SELECT
      ft.chunk_id,
      ROW_NUMBER() OVER (ORDER BY ft.fts_rank DESC, ft.created_at DESC) AS rank_pos
    FROM fts_top_k ft
  ),
  combined AS (
    SELECT
      COALESCE(vh.chunk_id, fh.chunk_id) AS chunk_id,
      (
        COALESCE(1.0 / (p.rrf_k + vh.rank_pos)::double precision, 0.0) +
        COALESCE(1.0 / (p.rrf_k + fh.rank_pos)::double precision, 0.0)
      ) AS rrf_score
    FROM vector_hits vh
    FULL OUTER JOIN fts_hits fh ON fh.chunk_id = vh.chunk_id
    CROSS JOIN params p
  )
  SELECT
    dc.id AS chunk_id,
    d.id AS document_id,
    kc.slug AS collection_slug,
    d.title AS document_title,
    d.doc_type,
    d.doc_date,
    dc.page_number,
    dc.context_header,
    dc.content,
    c.rrf_score
  FROM combined c
  INNER JOIN public.document_chunks dc ON dc.id = c.chunk_id
  INNER JOIN public.documents d ON d.id = dc.document_id
  INNER JOIN public.knowledge_collections kc ON kc.id = dc.collection_id
  WHERE dc.owner_id = (SELECT auth.uid())
    AND d.owner_id = (SELECT auth.uid())
    AND kc.owner_id = (SELECT auth.uid())
  ORDER BY c.rrf_score DESC, dc.chunk_index ASC
  LIMIT (SELECT p.max_rows FROM params p);
$$;

REVOKE ALL ON FUNCTION public.search_document_chunks_rrf(text, extensions.vector, text[], integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_document_chunks_rrf(text, extensions.vector, text[], integer, integer) TO authenticated;

-- ============================================================================
-- 4. Atomic PIN Lockout & Reset RPCs
-- ============================================================================
CREATE OR REPLACE FUNCTION public.record_pin_failure(
  p_user_id uuid,
  p_max_attempts integer DEFAULT 5,
  p_lock_minutes integer DEFAULT 15
)
RETURNS TABLE (
  failed_attempts integer,
  locked_until timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz;
  v_max_attempts integer := LEAST(GREATEST(COALESCE(p_max_attempts, 5), 1), 10);
  v_lock_minutes integer := GREATEST(COALESCE(p_lock_minutes, 15), 1);
  v_current_attempts integer;
  v_current_locked_until timestamptz;
  v_next_attempts integer;
  v_next_locked_until timestamptz;
BEGIN
  SELECT p.pin_failed_attempts, p.pin_locked_until
  INTO v_current_attempts, v_current_locked_until
  FROM public.profiles p
  WHERE p.id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  v_now := clock_timestamp();

  IF v_current_locked_until IS NOT NULL AND v_current_locked_until > v_now THEN
    failed_attempts := v_current_attempts;
    locked_until := v_current_locked_until;
    RETURN NEXT;
    RETURN;
  END IF;

  IF v_current_locked_until IS NOT NULL AND v_current_locked_until <= v_now THEN
    v_next_attempts := 1;
  ELSE
    v_next_attempts := LEAST(v_current_attempts + 1, 10);
  END IF;

  IF v_next_attempts >= v_max_attempts THEN
    v_next_locked_until := v_now + make_interval(mins => v_lock_minutes);
  ELSE
    v_next_locked_until := NULL;
  END IF;

  UPDATE public.profiles
  SET pin_failed_attempts = v_next_attempts,
      pin_locked_until = v_next_locked_until
  WHERE id = p_user_id;

  failed_attempts := v_next_attempts;
  locked_until := v_next_locked_until;
  RETURN NEXT;
  RETURN;
END;
$$;

REVOKE ALL ON FUNCTION public.record_pin_failure(uuid, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_pin_failure(uuid, integer, integer) TO service_role;

DROP FUNCTION IF EXISTS public.reset_pin_failures(uuid);

CREATE OR REPLACE FUNCTION public.reset_pin_failures(
  p_user_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_user_id IS NULL THEN
    RETURN false;
  END IF;

  UPDATE public.profiles
  SET pin_failed_attempts = 0,
      pin_locked_until = NULL
  WHERE id = p_user_id
    AND (pin_locked_until IS NULL OR pin_locked_until <= clock_timestamp());

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.reset_pin_failures(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_pin_failures(uuid) TO service_role;

-- ============================================================================
-- 5. Auth User Creation Trigger & Idempotent Backfill for All Existing Users
-- ============================================================================
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.handle_new_auth_user();

INSERT INTO public.profiles (
  id,
  email,
  display_name,
  role,
  preferred_locale,
  pin_hash,
  pin_failed_attempts,
  pin_locked_until
)
SELECT
  u.id,
  coalesce(u.email, ''),
  coalesce(
    u.raw_user_meta_data->>'full_name',
    u.raw_user_meta_data->>'display_name',
    split_part(coalesce(u.email, ''), '@', 1)
  ),
  CASE
    WHEN u.id = '62fa2e93-fcdc-44a8-aeb4-72c9bd5af555'::uuid THEN 'admin'
    ELSE 'member'
  END,
  'bg',
  NULL,
  0,
  NULL
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.knowledge_collections (owner_id, slug, name, description, is_default)
SELECT
  u.id,
  'personal_docs',
  'Лични документи',
  'Основна колекция за лични документи',
  true
FROM auth.users u
ON CONFLICT (owner_id, slug) DO NOTHING;
