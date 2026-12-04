export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      chat_messages: {
        Row: {
          content: string
          created_at: string
          department_id: string | null
          expires_at: string
          id: string
          metadata: NonNullable<Json>
          owner_id: string
          referenced_document_ids: string[]
          sender_role: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          department_id?: string | null
          expires_at?: string
          id?: string
          metadata?: NonNullable<Json>
          owner_id: string
          referenced_document_ids?: string[]
          sender_role: string
          session_id: string
        }
        Update: {
          content?: string
          created_at?: string
          department_id?: string | null
          expires_at?: string
          id?: string
          metadata?: NonNullable<Json>
          owner_id?: string
          referenced_document_ids?: string[]
          sender_role?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_sessions: {
        Row: {
          active_department_id: string | null
          created_at: string
          expires_at: string
          id: string
          is_title_custom: boolean
          last_message_at: string
          owner_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_department_id?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          is_title_custom?: boolean
          last_message_at?: string
          owner_id: string
          title?: string
          updated_at?: string
        }
        Update: {
          active_department_id?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          is_title_custom?: boolean
          last_message_at?: string
          owner_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_sessions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      document_chunks: {
        Row: {
          chunk_index: number
          collection_id: string
          content: string
          context_header: string
          contextual_content: string
          created_at: string
          document_id: string
          embedding: string | null
          fts: unknown
          id: string
          metadata: NonNullable<Json>
          owner_id: string
          page_number: number | null
        }
        ComputedFields: never
        Insert: {
          chunk_index: number
          collection_id: string
          content: string
          context_header?: string
          contextual_content: string
          created_at?: string
          document_id: string
          embedding?: string | null
          fts?: never
          id?: string
          metadata?: NonNullable<Json>
          owner_id: string
          page_number?: number | null
        }
        Update: {
          chunk_index?: number
          collection_id?: string
          content?: string
          context_header?: string
          contextual_content?: string
          created_at?: string
          document_id?: string
          embedding?: string | null
          fts?: never
          id?: string
          metadata?: NonNullable<Json>
          owner_id?: string
          page_number?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "document_chunks_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "knowledge_collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_chunks_doc_collection_owner_fkey"
            columns: ["document_id", "collection_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id", "collection_id", "owner_id"]
          },
          {
            foreignKeyName: "document_chunks_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          collection_id: string
          created_at: string
          doc_date: string | null
          doc_type: string
          expires_at: string | null
          file_size_bytes: number
          fts: unknown
          id: string
          language: string
          metadata: NonNullable<Json>
          mime_type: string
          original_file_name: string
          owner_id: string
          processing_error: string | null
          processing_status: string
          raw_ocr_text: string
          sender: string
          storage_path: string
          storage_provider: string
          summary_text: string
          tags: string[]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          collection_id: string
          created_at?: string
          doc_date?: string | null
          doc_type?: string
          expires_at?: string | null
          file_size_bytes: number
          fts?: never
          id?: string
          language?: string
          metadata?: NonNullable<Json>
          mime_type: string
          original_file_name: string
          owner_id: string
          processing_error?: string | null
          processing_status?: string
          raw_ocr_text?: string
          sender?: string
          storage_path: string
          storage_provider?: string
          summary_text?: string
          tags?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          collection_id?: string
          created_at?: string
          doc_date?: string | null
          doc_type?: string
          expires_at?: string | null
          file_size_bytes?: number
          fts?: never
          id?: string
          language?: string
          metadata?: NonNullable<Json>
          mime_type?: string
          original_file_name?: string
          owner_id?: string
          processing_error?: string | null
          processing_status?: string
          raw_ocr_text?: string
          sender?: string
          storage_path?: string
          storage_provider?: string
          summary_text?: string
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "knowledge_collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_collections: {
        Row: {
          created_at: string
          description: string
          id: string
          is_default: boolean
          name: string
          owner_id: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          is_default?: boolean
          name: string
          owner_id: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          is_default?: boolean
          name?: string
          owner_id?: string
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_collections_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          email: string
          id: string
          pin_failed_attempts: number
          pin_hash: string | null
          pin_locked_until: string | null
          preferred_locale: string
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          email?: string
          id: string
          pin_failed_attempts?: number
          pin_hash?: string | null
          pin_locked_until?: string | null
          preferred_locale?: string
          role?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          email?: string
          id?: string
          pin_failed_attempts?: number
          pin_hash?: string | null
          pin_locked_until?: string | null
          preferred_locale?: string
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_memories: {
        Row: {
          category: string
          confidence: number
          created_at: string
          embedding: string | null
          fact_key: string
          fact_value: string
          fts: unknown
          id: string
          normalized_key: string | null
          owner_id: string
          source_chat_message_id: string | null
          source_document_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          confidence?: number
          created_at?: string
          embedding?: string | null
          fact_key: string
          fact_value: string
          fts?: never
          id?: string
          normalized_key?: never
          owner_id: string
          source_chat_message_id?: string | null
          source_document_id?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          confidence?: number
          created_at?: string
          embedding?: string | null
          fact_key?: string
          fact_value?: string
          fts?: never
          id?: string
          normalized_key?: never
          owner_id?: string
          source_chat_message_id?: string | null
          source_document_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_memories_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_memories_source_chat_message_id_fkey"
            columns: ["source_chat_message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_memories_source_document_id_fkey"
            columns: ["source_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      user_tool_permissions: {
        Row: {
          allowed: boolean
          created_at: string
          department_id: string
          granted_by: string | null
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allowed?: boolean
          created_at?: string
          department_id: string
          granted_by?: string | null
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          allowed?: boolean
          created_at?: string
          department_id?: string
          granted_by?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_tool_permissions_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_tool_permissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vault_items: {
        Row: {
          auth_tag: string
          category: string
          ciphertext: string
          created_at: string
          id: string
          is_secret: boolean
          iv: string
          key_version: number
          login_url: string
          notes: string
          owner_id: string
          service_name: string
          updated_at: string
          username_or_email: string
        }
        ComputedFields: never
        Insert: {
          auth_tag: string
          category?: string
          ciphertext: string
          created_at?: string
          id?: string
          is_secret?: boolean
          iv: string
          key_version?: number
          login_url?: string
          notes?: string
          owner_id: string
          service_name: string
          updated_at?: string
          username_or_email?: string
        }
        Update: {
          auth_tag?: string
          category?: string
          ciphertext?: string
          created_at?: string
          id?: string
          is_secret?: boolean
          iv?: string
          key_version?: number
          login_url?: string
          notes?: string
          owner_id?: string
          service_name?: string
          updated_at?: string
          username_or_email?: string
        }
        Relationships: [
          {
            foreignKeyName: "vault_items_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      immutable_unaccent: { Args: { input: string }; Returns: string }
      record_pin_failure: {
        Args: {
          p_lock_minutes?: number
          p_max_attempts?: number
          p_user_id: string
        }
        Returns: {
          failed_attempts: number
          locked_until: string
        }[]
      }
      reset_pin_failures: { Args: { p_user_id: string }; Returns: boolean }
      search_document_chunks_rrf: {
        Args: {
          p_collection_slugs?: string[]
          p_limit?: number
          p_query: string
          p_query_embedding?: string
          p_rrf_k?: number
        }
        Returns: {
          chunk_id: string
          collection_slug: string
          content: string
          context_header: string
          doc_date: string
          doc_type: string
          document_id: string
          document_title: string
          page_number: number
          rrf_score: number
        }[]
      }
      set_initial_pin_hash: {
        Args: { p_pin_hash: string; p_user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
