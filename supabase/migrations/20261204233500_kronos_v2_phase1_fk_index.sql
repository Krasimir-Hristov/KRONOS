-- Covering index for composite foreign key document_chunks_doc_collection_owner_fkey
CREATE INDEX IF NOT EXISTS document_chunks_doc_collection_owner_idx
  ON public.document_chunks (document_id, collection_id, owner_id);
