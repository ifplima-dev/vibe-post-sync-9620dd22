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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      ai_caption_settings: {
        Row: {
          caption_length: string
          created_at: string
          cta: string | null
          enabled: boolean
          extra_instructions: string | null
          hashtag_count: number
          id: string
          tone: string
          updated_at: string
          use_emoji: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          caption_length?: string
          created_at?: string
          cta?: string | null
          enabled?: boolean
          extra_instructions?: string | null
          hashtag_count?: number
          id?: string
          tone?: string
          updated_at?: string
          use_emoji?: boolean
          user_id: string
        }
        Update: {
          caption_length?: string
          created_at?: string
          cta?: string | null
          enabled?: boolean
          extra_instructions?: string | null
          hashtag_count?: number
          id?: string
          tone?: string
          updated_at?: string
          use_emoji?: boolean
          user_id?: string
        }
        Relationships: []
      }
      auto_schedule_settings: {
        Row: {
          daily_times: number[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          daily_times?: number[]
          user_id: string
        }
        Update: {
          daily_times?: number[]
          user_id?: string
        }
        Relationships: []
      }
      comments: {
        Row: {
          author_name: string | null
          author_profile_pic: string | null
          comment_text: string
          created_at: string
          id: string
          is_hidden: boolean
          platform: string
          platform_comment_id: string
          post_id: string
          replied: boolean
          reply_text: string | null
          synced_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          author_name?: string | null
          author_profile_pic?: string | null
          comment_text: string
          created_at?: string
          id?: string
          is_hidden?: boolean
          platform: string
          platform_comment_id: string
          post_id: string
          replied?: boolean
          reply_text?: string | null
          synced_at?: string
          user_id: string
        }
        Update: {
          author_name?: string | null
          author_profile_pic?: string | null
          comment_text?: string
          created_at?: string
          id?: string
          is_hidden?: boolean
          platform?: string
          platform_comment_id?: string
          post_id?: string
          replied?: boolean
          reply_text?: string | null
          synced_at?: string
          user_id?: string
        }
        Relationships: []
      }
      connected_accounts: {
        Row: {
          access_token: string | null
          connected_at: string | null
          created_at: string
          id: string
          instagram_account_id: string | null
          is_connected: boolean
          page_id: string | null
          platform: string
          platform_username: string | null
          refresh_token: string | null
          token_expires_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          connected_at?: string | null
          created_at?: string
          id?: string
          instagram_account_id?: string | null
          is_connected?: boolean
          page_id?: string | null
          platform: string
          platform_username?: string | null
          refresh_token?: string | null
          token_expires_at?: string | null
          user_id: string
        }
        Update: {
          access_token?: string | null
          connected_at?: string | null
          created_at?: string
          id?: string
          instagram_account_id?: string | null
          is_connected?: boolean
          page_id?: string | null
          platform?: string
          platform_username?: string | null
          refresh_token?: string | null
          token_expires_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      oauth_states: {
        Row: {
          created_at: string
          expires_at: string
          platform: string
          redirect_uri: string
          state_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          platform: string
          redirect_uri: string
          state_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          platform?: string
          redirect_uri?: string
          state_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          display_name: string | null
          id: string
          updated_at: string
          user_id: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
          user_id: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
          user_id?: string
          username?: string | null
        }
        Relationships: []
      }
      publication_jobs: {
        Row: {
          created_at: string
          error_code: string | null
          external_id: string | null
          id: string
          lease_owner: string | null
          lease_until: string | null
          payload_hash: string
          pending_action: string | null
          phase: string
          platform: string
          provider_state: NonNullable<Json>
          request_key: string
          request_payload: NonNullable<Json>
          retryable: boolean
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_code?: string | null
          external_id?: string | null
          id?: string
          lease_owner?: string | null
          lease_until?: string | null
          payload_hash: string
          pending_action?: string | null
          phase?: string
          platform: string
          provider_state?: NonNullable<Json>
          request_key: string
          request_payload: NonNullable<Json>
          retryable?: boolean
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          error_code?: string | null
          external_id?: string | null
          id?: string
          lease_owner?: string | null
          lease_until?: string | null
          payload_hash?: string
          pending_action?: string | null
          phase?: string
          platform?: string
          provider_state?: NonNullable<Json>
          request_key?: string
          request_payload?: NonNullable<Json>
          retryable?: boolean
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      publication_quota_slots: {
        Row: {
          destination: string
          expires_at: string
          job_id: string
          platform: string
          reserved_at: string
        }
        ComputedFields: never
        Insert: {
          destination: string
          expires_at?: string
          job_id: string
          platform: string
          reserved_at?: string
        }
        Update: {
          destination?: string
          expires_at?: string
          job_id?: string
          platform?: string
          reserved_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "publication_quota_slots_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: true
            referencedRelation: "publication_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      publication_scheduler_lock: {
        Row: {
          id: boolean
          lease_owner: string | null
          lease_until: string | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          lease_owner?: string | null
          lease_until?: string | null
        }
        Update: {
          id?: boolean
          lease_owner?: string | null
          lease_until?: string | null
        }
        Relationships: []
      }
      r2_uploads: {
        Row: {
          byte_size: number
          content_type: string
          created_at: string
          file_name: string
          id: string
          object_key: string
          uploaded_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          byte_size: number
          content_type: string
          created_at?: string
          file_name: string
          id: string
          object_key: string
          uploaded_at?: string | null
          user_id: string
        }
        Update: {
          byte_size?: number
          content_type?: string
          created_at?: string
          file_name?: string
          id?: string
          object_key?: string
          uploaded_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      scheduled_posts: {
        Row: {
          created_at: string
          description: string | null
          error_message: string | null
          id: string
          last_attempt_at: string | null
          media_type: string | null
          media_urls: string[] | null
          platform_results: NonNullable<Json>
          platforms: string[]
          scheduled_date: string
          status: string
          title: string
          user_id: string
          video_file_url: string
          video_id: string | null
          video_name: string
          youtube_made_for_kids: boolean | null
          youtube_privacy: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          error_message?: string | null
          id?: string
          last_attempt_at?: string | null
          media_type?: string | null
          media_urls?: string[] | null
          platform_results?: NonNullable<Json>
          platforms: string[]
          scheduled_date: string
          status?: string
          title: string
          user_id: string
          video_file_url: string
          video_id?: string | null
          video_name: string
          youtube_made_for_kids?: boolean | null
          youtube_privacy?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          error_message?: string | null
          id?: string
          last_attempt_at?: string | null
          media_type?: string | null
          media_urls?: string[] | null
          platform_results?: NonNullable<Json>
          platforms?: string[]
          scheduled_date?: string
          status?: string
          title?: string
          user_id?: string
          video_file_url?: string
          video_id?: string | null
          video_name?: string
          youtube_made_for_kids?: boolean | null
          youtube_privacy?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_posts_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      video_stats: {
        Row: {
          comments: number
          id: string
          likes: number
          platform: string
          shares: number
          updated_at: string
          video_id: string
          views: number
        }
        ComputedFields: never
        Insert: {
          comments?: number
          id?: string
          likes?: number
          platform: string
          shares?: number
          updated_at?: string
          video_id: string
          views?: number
        }
        Update: {
          comments?: number
          id?: string
          likes?: number
          platform?: string
          shares?: number
          updated_at?: string
          video_id?: string
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "video_stats_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      videos: {
        Row: {
          created_at: string
          description: string | null
          duration: number | null
          file_url: string
          id: string
          status: string
          thumbnail_url: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          duration?: number | null
          file_url: string
          id?: string
          status?: string
          thumbnail_url?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          duration?: number | null
          file_url?: string
          id?: string
          status?: string
          thumbnail_url?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_publication_job: {
        Args: { p_id: string; p_lease: string; p_user_id: string }
        Returns: {
          created_at: string
          error_code: string | null
          external_id: string | null
          id: string
          lease_owner: string | null
          lease_until: string | null
          payload_hash: string
          pending_action: string | null
          phase: string
          platform: string
          provider_state: NonNullable<Json>
          request_key: string
          request_payload: NonNullable<Json>
          retryable: boolean
          status: string
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "publication_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_publication_tick: { Args: { p_owner: string }; Returns: boolean }
      list_due_publications: {
        Args: { p_limit?: number; p_owner?: string }
        Returns: {
          id: string
          user_id: string
        }[]
      }
      preview_auto_schedule: {
        Args: { p_count: number; p_reserved?: string[]; p_times: number[] }
        Returns: {
          scheduled_date: string
        }[]
      }
      r2_storage_usage_bytes: { Args: { p_owner: string }; Returns: number }
      release_publication_tick: {
        Args: { p_owner: string }
        Returns: undefined
      }
      reserve_publication_quota: {
        Args: {
          p_destination: string
          p_job: string
          p_limit: number
          p_platform: string
          p_usage: number
          p_user: string
        }
        Returns: Json
      }
      reserve_r2_upload: {
        Args: {
          p_extension: string
          p_id: string
          p_name: string
          p_owner: string
          p_size: number
          p_type: string
        }
        Returns: {
          byte_size: number
          content_type: string
          created_at: string
          file_name: string
          id: string
          object_key: string
          uploaded_at: string | null
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "r2_uploads"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      save_auto_scheduled_post: {
        Args: { p_draft: Json; p_times: number[] }
        Returns: {
          id: string
          scheduled_date: string
        }[]
      }
      socialhub_storage_usage_bytes: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      valid_daily_schedule_times: {
        Args: { p_times: number[] }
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
