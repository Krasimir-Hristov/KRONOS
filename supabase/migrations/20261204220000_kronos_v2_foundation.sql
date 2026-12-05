-- KRONOS v2 — Phase 1 Foundation Migration
-- Replaces empty/legacy v1 schema with v2 multi-collection RAG, AES-256-GCM vault,
-- column-hardened profiles, RBAC user_tool_permissions, and private langgraph checkpointer.

-- ============================================================================
-- 1. Extensions & Immutable Unaccent Helper
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.immutable_unaccent(input text)
RETURNS text
LANGUAGE sql
IMMUTABLE
STRICT
PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT extensions.unaccent('extensions.unaccent', $1);
$$;

-- ============================================================================
-- 2. Drop Legacy v1 Functions & Tables (Preserve rls_auto_enable + ensure_rls)
-- ============================================================================
DROP FUNCTION IF EXISTS public.append_chat_message(uuid, text, text, jsonb, uuid[], uuid[]);
DROP FUNCTION IF EXISTS public.save_deduplicated_vault_facts(uuid, jsonb);
DROP FUNCTION IF EXISTS public.scrub_purged_documents_from_chat(uuid[]);
DROP FUNCTION IF EXISTS public.scrub_purged_facts_from_chat(uuid[]);
DROP FUNCTION IF EXISTS public.search_documents_classic(text, text, text, boolean, text, integer, integer);
DROP FUNCTION IF EXISTS public.search_documents_hybrid(text, extensions.vector, text, text, date, date, integer);

DROP TABLE IF EXISTS public.chat_messages CASCADE;
DROP TABLE IF EXISTS public.chat_sessions CASCADE;
DROP TABLE IF EXISTS public.vault_items CASCADE;
DROP TABLE IF EXISTS public.documents CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;

-- ============================================================================
-- 3. Private Schema & Updated-At Trigger Helper
-- ============================================================================
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  new.updated_at = clock_timestamp();
  RETURN new;
END;
$$;

-- ============================================================================
-- 4. Core v2 Tables (RLS Enabled + InitPlan auth.uid() + FK Indexes)
-- ============================================================================

-- 4.1 public.profiles
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL DEFAULT '',
  display_name text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  preferred_locale text NOT NULL DEFAULT 'bg' CHECK (preferred_locale IN ('bg', 'en', 'el', 'de')),
  pin_hash text,
  pin_failed_attempts integer NOT NULL DEFAULT 0 CHECK (pin_failed_attempts >= 0 AND pin_failed_attempts <= 10),
  pin_locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, email, display_name, role, preferred_locale, pin_failed_attempts, pin_locked_until, created_at, updated_at) ON public.profiles TO authenticated;
GRANT UPDATE (display_name, preferred_locale) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

CREATE POLICY profiles_select
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = id);

CREATE POLICY profiles_update
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

-- 4.2 public.user_tool_permissions (RBAC for Plug-and-Play Departments)
CREATE TABLE public.user_tool_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  department_id text NOT NULL CHECK (char_length(trim(department_id)) > 0),
  allowed boolean NOT NULL DEFAULT true,
  granted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (user_id, department_id)
);

CREATE INDEX user_tool_permissions_user_id_idx ON public.user_tool_permissions (user_id);
CREATE INDEX user_tool_permissions_granted_by_idx ON public.user_tool_permissions (granted_by);

ALTER TABLE public.user_tool_permissions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.user_tool_permissions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.user_tool_permissions TO authenticated;
GRANT ALL ON public.user_tool_permissions TO service_role;

CREATE POLICY user_tool_permissions_select
  ON public.user_tool_permissions
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- 4.3 public.knowledge_collections (Namespaced RAG Collections)
CREATE TABLE public.knowledge_collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  slug text NOT NULL CHECK (slug ~ '^[a-z][a-z0-9_]{1,62}$'),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (owner_id, slug)
);

CREATE INDEX knowledge_collections_owner_id_idx ON public.knowledge_collections (owner_id);
CREATE UNIQUE INDEX knowledge_collections_one_default_idx
  ON public.knowledge_collections (owner_id)
  WHERE is_default = true;

ALTER TABLE public.knowledge_collections ENABLE ROW LEVEL SECURITY;

CREATE POLICY knowledge_collections_select
  ON public.knowledge_collections
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = owner_id);

CREATE POLICY knowledge_collections_insert
  ON public.knowledge_collections
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = owner_id);

CREATE POLICY knowledge_collections_update
  ON public.knowledge_collections
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = owner_id)
  WITH CHECK ((select auth.uid()) = owner_id);

CREATE POLICY knowledge_collections_delete
  ON public.knowledge_collections
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = owner_id);

-- 4.4 public.documents
CREATE TABLE public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  collection_id uuid NOT NULL REFERENCES public.knowledge_collections(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(trim(title)) > 0),
  doc_type text NOT NULL DEFAULT 'other',
  sender text NOT NULL DEFAULT '',
  doc_date date,
  expires_at date,
  language text NOT NULL DEFAULT 'unknown',
  tags text[] NOT NULL DEFAULT '{}'::text[],
  storage_provider text NOT NULL DEFAULT 'supabase' CHECK (storage_provider IN ('supabase', 'cloudflare_r2')),
  storage_path text NOT NULL UNIQUE,
  original_file_name text NOT NULL,
  mime_type text NOT NULL,
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 52428800),
  raw_ocr_text text NOT NULL DEFAULT '',
  summary_text text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  processing_status text NOT NULL DEFAULT 'pending' CHECK (processing_status IN ('pending', 'processing', 'completed', 'failed')),
  processing_error text,
  fts tsvector GENERATED ALWAYS AS (
    to_tsvector(
      'simple',
      public.immutable_unaccent(
        coalesce(title, '') || ' ' ||
        coalesce(sender, '') || ' ' ||
        coalesce(doc_type, '') || ' ' ||
        coalesce(original_file_name, '') || ' ' ||
        coalesce(summary_text, '') || ' ' ||
        coalesce(raw_ocr_text, '')
      )
    )
  ) STORED,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX documents_owner_collection_idx ON public.documents (owner_id, collection_id, created_at DESC);
CREATE INDEX documents_collection_id_idx ON public.documents (collection_id);
CREATE INDEX documents_owner_doc_date_idx ON public.documents (owner_id, doc_date DESC);
CREATE INDEX documents_fts_gin_idx ON public.documents USING gin (fts);
CREATE INDEX documents_tags_gin_idx ON public.documents USING gin (tags);

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY documents_select
  ON public.documents
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = owner_id);

CREATE POLICY documents_insert
  ON public.documents
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select auth.uid()) = owner_id
    AND EXISTS (
      SELECT 1
      FROM public.knowledge_collections kc
      WHERE kc.id = collection_id
        AND kc.owner_id = (select auth.uid())
    )
  );

CREATE POLICY documents_update
  ON public.documents
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = owner_id)
  WITH CHECK (
    (select auth.uid()) = owner_id
    AND EXISTS (
      SELECT 1
      FROM public.knowledge_collections kc
      WHERE kc.id = collection_id
        AND kc.owner_id = (select auth.uid())
    )
  );

CREATE POLICY documents_delete
  ON public.documents
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = owner_id);

-- 4.5 public.document_chunks (Contextual Embeddings + Hybrid FTS)
CREATE TABLE public.document_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  collection_id uuid NOT NULL REFERENCES public.knowledge_collections(id) ON DELETE CASCADE,
  chunk_index integer NOT NULL CHECK (chunk_index >= 0),
  page_number integer CHECK (page_number IS NULL OR page_number >= 1),
  context_header text NOT NULL DEFAULT '',
  content text NOT NULL,
  contextual_content text NOT NULL,
  embedding extensions.vector(1536),
  fts tsvector GENERATED ALWAYS AS (
    to_tsvector('simple', public.immutable_unaccent(contextual_content))
  ) STORED,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (document_id, chunk_index)
);

CREATE INDEX document_chunks_owner_collection_idx ON public.document_chunks (owner_id, collection_id);
CREATE INDEX document_chunks_collection_id_idx ON public.document_chunks (collection_id);
CREATE INDEX document_chunks_document_id_idx ON public.document_chunks (document_id);
CREATE INDEX document_chunks_fts_gin_idx ON public.document_chunks USING gin (fts);
CREATE INDEX document_chunks_embedding_hnsw_idx ON public.document_chunks USING hnsw (embedding extensions.vector_cosine_ops);

ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;

CREATE POLICY document_chunks_select
  ON public.document_chunks
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = owner_id);

CREATE POLICY document_chunks_insert
  ON public.document_chunks
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select auth.uid()) = owner_id
    AND EXISTS (
      SELECT 1
      FROM public.documents d
      WHERE d.id = document_id
        AND d.owner_id = (select auth.uid())
    )
    AND EXISTS (
      SELECT 1
      FROM public.knowledge_collections kc
      WHERE kc.id = collection_id
        AND kc.owner_id = (select auth.uid())
    )
  );

CREATE POLICY document_chunks_update
  ON public.document_chunks
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = owner_id)
  WITH CHECK (
    (select auth.uid()) = owner_id
    AND EXISTS (
      SELECT 1
      FROM public.documents d
      WHERE d.id = document_id
        AND d.owner_id = (select auth.uid())
    )
    AND EXISTS (
      SELECT 1
      FROM public.knowledge_collections kc
      WHERE kc.id = collection_id
        AND kc.owner_id = (select auth.uid())
    )
  );

CREATE POLICY document_chunks_delete
  ON public.document_chunks
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = owner_id);

-- 4.6 public.chat_sessions & public.chat_messages (365-day retention)
CREATE TABLE public.chat_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Нов разговор',
  is_title_custom boolean NOT NULL DEFAULT false,
  active_department_id text,
  last_message_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL DEFAULT (clock_timestamp() + interval '365 days'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX chat_sessions_owner_last_msg_idx ON public.chat_sessions (owner_id, last_message_at DESC);
CREATE INDEX chat_sessions_expires_at_idx ON public.chat_sessions (expires_at);

ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY chat_sessions_select
  ON public.chat_sessions
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = owner_id);

CREATE POLICY chat_sessions_insert
  ON public.chat_sessions
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = owner_id);

CREATE POLICY chat_sessions_update
  ON public.chat_sessions
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = owner_id)
  WITH CHECK ((select auth.uid()) = owner_id);

CREATE POLICY chat_sessions_delete
  ON public.chat_sessions
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = owner_id);

CREATE TABLE public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.chat_sessions(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_role text NOT NULL CHECK (sender_role IN ('user', 'assistant', 'system')),
  department_id text,
  content text NOT NULL,
  referenced_document_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  expires_at timestamptz NOT NULL DEFAULT (clock_timestamp() + interval '365 days'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX chat_messages_session_created_idx ON public.chat_messages (session_id, created_at ASC);
CREATE INDEX chat_messages_owner_id_idx ON public.chat_messages (owner_id);
CREATE INDEX chat_messages_expires_at_idx ON public.chat_messages (expires_at);

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY chat_messages_select
  ON public.chat_messages
  FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) = owner_id
    AND EXISTS (
      SELECT 1
      FROM public.chat_sessions cs
      WHERE cs.id = session_id
        AND cs.owner_id = (select auth.uid())
    )
  );

CREATE POLICY chat_messages_insert
  ON public.chat_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select auth.uid()) = owner_id
    AND EXISTS (
      SELECT 1
      FROM public.chat_sessions cs
      WHERE cs.id = session_id
        AND cs.owner_id = (select auth.uid())
    )
  );

CREATE POLICY chat_messages_update
  ON public.chat_messages
  FOR UPDATE
  TO authenticated
  USING (
    (select auth.uid()) = owner_id
    AND EXISTS (
      SELECT 1
      FROM public.chat_sessions cs
      WHERE cs.id = session_id
        AND cs.owner_id = (select auth.uid())
    )
  )
  WITH CHECK (
    (select auth.uid()) = owner_id
    AND EXISTS (
      SELECT 1
      FROM public.chat_sessions cs
      WHERE cs.id = session_id
        AND cs.owner_id = (select auth.uid())
    )
  );

CREATE POLICY chat_messages_delete
  ON public.chat_messages
  FOR DELETE
  TO authenticated
  USING (
    (select auth.uid()) = owner_id
    AND EXISTS (
      SELECT 1
      FROM public.chat_sessions cs
      WHERE cs.id = session_id
        AND cs.owner_id = (select auth.uid())
    )
  );

-- 4.7 public.user_memories (AI-Accessible Personal Facts & Form Fills)
CREATE TABLE public.user_memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'personal' CHECK (category IN ('personal', 'address', 'finance', 'tax', 'form_fill', 'health', 'work', 'other')),
  fact_key text NOT NULL,
  fact_value text NOT NULL,
  normalized_key text GENERATED ALWAYS AS (lower(trim(public.immutable_unaccent(fact_key)))) STORED,
  source_document_id uuid REFERENCES public.documents(id) ON DELETE SET NULL,
  source_chat_message_id uuid REFERENCES public.chat_messages(id) ON DELETE SET NULL,
  confidence real NOT NULL DEFAULT 1.0 CHECK (confidence >= 0 AND confidence <= 1),
  embedding extensions.vector(1536),
  fts tsvector GENERATED ALWAYS AS (
    to_tsvector('simple', public.immutable_unaccent(fact_key || ' ' || fact_value))
  ) STORED,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (owner_id, normalized_key)
);

CREATE INDEX user_memories_owner_category_idx ON public.user_memories (owner_id, category);
CREATE INDEX user_memories_source_doc_idx ON public.user_memories (source_document_id);
CREATE INDEX user_memories_source_msg_idx ON public.user_memories (source_chat_message_id);
CREATE INDEX user_memories_fts_gin_idx ON public.user_memories USING gin (fts);
CREATE INDEX user_memories_embedding_hnsw_idx ON public.user_memories USING hnsw (embedding extensions.vector_cosine_ops);

ALTER TABLE public.user_memories ENABLE ROW LEVEL SECURITY;

CREATE POLICY user_memories_select
  ON public.user_memories
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = owner_id);

CREATE POLICY user_memories_insert
  ON public.user_memories
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = owner_id);

CREATE POLICY user_memories_update
  ON public.user_memories
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = owner_id)
  WITH CHECK ((select auth.uid()) = owner_id);

CREATE POLICY user_memories_delete
  ON public.user_memories
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = owner_id);

-- 4.8 public.vault_items (Strictly AES-256-GCM UI-Only Secrets; NO value_plain, NO embedding)
CREATE TABLE public.vault_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  service_name text NOT NULL CHECK (char_length(trim(service_name)) > 0),
  category text NOT NULL DEFAULT 'login' CHECK (category IN ('login', 'banking', 'gov', 'device', 'other')),
  username_or_email text NOT NULL DEFAULT '',
  login_url text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  is_secret boolean NOT NULL DEFAULT true,
  ciphertext text NOT NULL,
  iv text NOT NULL,
  auth_tag text NOT NULL,
  key_version integer NOT NULL DEFAULT 1 CHECK (key_version >= 1),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX vault_items_owner_category_idx ON public.vault_items (owner_id, category);

ALTER TABLE public.vault_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY vault_items_select
  ON public.vault_items
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = owner_id);

CREATE POLICY vault_items_insert
  ON public.vault_items
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = owner_id);

CREATE POLICY vault_items_update
  ON public.vault_items
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = owner_id)
  WITH CHECK ((select auth.uid()) = owner_id);

CREATE POLICY vault_items_delete
  ON public.vault_items
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = owner_id);

-- ============================================================================
-- 5. Hybrid RRF Search RPC (SECURITY INVOKER, Schema-Qualified Vector Ops)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.search_document_chunks_rrf(
  p_query text,
  p_query_embedding extensions.vector(1536),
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
  vector_hits AS (
    SELECT
      dc.id AS chunk_id,
      ROW_NUMBER() OVER (
        ORDER BY dc.embedding operator(extensions.<=>) p_query_embedding ASC, dc.created_at DESC
      ) AS rank_pos
    FROM public.document_chunks dc
    INNER JOIN public.knowledge_collections kc ON kc.id = dc.collection_id
    CROSS JOIN params p
    WHERE p_query_embedding IS NOT NULL
      AND dc.embedding IS NOT NULL
      AND dc.owner_id = p.current_uid
      AND kc.owner_id = p.current_uid
      AND (p_collection_slugs IS NULL OR kc.slug = ANY(p_collection_slugs))
    ORDER BY dc.embedding operator(extensions.<=>) p_query_embedding ASC, dc.created_at DESC
    LIMIT (SELECT p.max_rows * 4 FROM params p)
  ),
  fts_hits AS (
    SELECT
      dc.id AS chunk_id,
      ROW_NUMBER() OVER (
        ORDER BY ts_rank_cd(dc.fts, fq.tsq) DESC, dc.created_at DESC
      ) AS rank_pos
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
-- 6. Atomic PIN Security RPCs (service_role ONLY)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_initial_pin_hash(
  p_user_id uuid,
  p_pin_hash text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_user_id IS NULL OR p_pin_hash IS NULL OR char_length(trim(p_pin_hash)) = 0 THEN
    RETURN false;
  END IF;

  UPDATE public.profiles
  SET pin_hash = p_pin_hash,
      pin_failed_attempts = 0,
      pin_locked_until = NULL
  WHERE id = p_user_id
    AND pin_hash IS NULL;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.set_initial_pin_hash(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_initial_pin_hash(uuid, text) TO service_role;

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
  v_now timestamptz := clock_timestamp();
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

CREATE OR REPLACE FUNCTION public.reset_pin_failures(
  p_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.profiles
  SET pin_failed_attempts = 0,
      pin_locked_until = NULL
  WHERE id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reset_pin_failures(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_pin_failures(uuid) TO service_role;

-- ============================================================================
-- 7. Private LangGraph Schema (@langchain/langgraph-checkpoint-postgres@1.1.4)
-- ============================================================================
CREATE SCHEMA IF NOT EXISTS langgraph;
REVOKE ALL ON SCHEMA langgraph FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS langgraph.checkpoint_migrations (
  v integer PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS langgraph.checkpoints (
  thread_id text NOT NULL,
  checkpoint_ns text NOT NULL DEFAULT '',
  checkpoint_id text NOT NULL,
  parent_checkpoint_id text,
  type text,
  checkpoint jsonb NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id)
);

CREATE TABLE IF NOT EXISTS langgraph.checkpoint_blobs (
  thread_id text NOT NULL,
  checkpoint_ns text NOT NULL DEFAULT '',
  channel text NOT NULL,
  version text NOT NULL,
  type text NOT NULL,
  blob bytea,
  PRIMARY KEY (thread_id, checkpoint_ns, channel, version)
);

CREATE TABLE IF NOT EXISTS langgraph.checkpoint_writes (
  thread_id text NOT NULL,
  checkpoint_ns text NOT NULL DEFAULT '',
  checkpoint_id text NOT NULL,
  task_id text NOT NULL,
  idx integer NOT NULL,
  channel text NOT NULL,
  type text,
  blob bytea NOT NULL,
  task_path text NOT NULL DEFAULT '',
  PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id, task_id, idx)
);

INSERT INTO langgraph.checkpoint_migrations (v)
VALUES (0), (1), (2), (3), (4), (5)
ON CONFLICT (v) DO NOTHING;

ALTER TABLE langgraph.checkpoint_migrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE langgraph.checkpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE langgraph.checkpoint_blobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE langgraph.checkpoint_writes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON langgraph.checkpoint_migrations FROM PUBLIC, anon, authenticated;
REVOKE ALL ON langgraph.checkpoints FROM PUBLIC, anon, authenticated;
REVOKE ALL ON langgraph.checkpoint_blobs FROM PUBLIC, anon, authenticated;
REVOKE ALL ON langgraph.checkpoint_writes FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 8. Triggers, Auth User Handler, Storage Policies & Admin Backfill
-- ============================================================================
CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER user_tool_permissions_set_updated_at
  BEFORE UPDATE ON public.user_tool_permissions
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER knowledge_collections_set_updated_at
  BEFORE UPDATE ON public.knowledge_collections
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER documents_set_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER user_memories_set_updated_at
  BEFORE UPDATE ON public.user_memories
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER vault_items_set_updated_at
  BEFORE UPDATE ON public.vault_items
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER chat_sessions_set_updated_at
  BEFORE UPDATE ON public.chat_sessions
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE OR REPLACE FUNCTION private.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role text := CASE
    WHEN new.id = '62fa2e93-fcdc-44a8-aeb4-72c9bd5af555'::uuid THEN 'admin'
    ELSE 'member'
  END;
BEGIN
  INSERT INTO public.profiles (id, email, display_name, role)
  VALUES (
    new.id,
    coalesce(new.email, ''),
    coalesce(
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'display_name',
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    v_role
  )
  ON CONFLICT (id) DO UPDATE
  SET email = excluded.email,
      updated_at = clock_timestamp();

  INSERT INTO public.knowledge_collections (owner_id, slug, name, description, is_default)
  VALUES (
    new.id,
    'personal_docs',
    'Лични документи',
    'Основна колекция за лични документи',
    true
  )
  ON CONFLICT (owner_id, slug) DO NOTHING;

  RETURN new;
END;
$$;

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
  'admin',
  'bg',
  NULL,
  0,
  NULL
FROM auth.users u
WHERE u.id = '62fa2e93-fcdc-44a8-aeb4-72c9bd5af555'::uuid
ON CONFLICT (id) DO UPDATE
SET email = excluded.email,
    role = 'admin',
    preferred_locale = 'bg',
    pin_hash = NULL,
    pin_failed_attempts = 0,
    pin_locked_until = NULL,
    updated_at = clock_timestamp();

INSERT INTO public.knowledge_collections (owner_id, slug, name, description, is_default)
SELECT
  u.id,
  'personal_docs',
  'Лични документи',
  'Основна колекция за лични документи',
  true
FROM auth.users u
WHERE u.id = '62fa2e93-fcdc-44a8-aeb4-72c9bd5af555'::uuid
ON CONFLICT (owner_id, slug) DO NOTHING;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'kronos-vault',
  'kronos-vault',
  false,
  52428800,
  ARRAY[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/bmp',
    'image/avif',
    'image/heic',
    'image/heif',
    'text/html',
    'text/plain',
    'text/markdown',
    'text/csv',
    'application/json',
    'application/xml',
    'text/xml',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 52428800,
    allowed_mime_types = excluded.allowed_mime_types;

DROP POLICY IF EXISTS kronos_vault_select ON storage.objects;
CREATE POLICY kronos_vault_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'kronos-vault'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS kronos_vault_insert ON storage.objects;
CREATE POLICY kronos_vault_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'kronos-vault'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS kronos_vault_update ON storage.objects;
CREATE POLICY kronos_vault_update
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'kronos-vault'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'kronos-vault'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS kronos_vault_delete ON storage.objects;
CREATE POLICY kronos_vault_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'kronos-vault'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );
