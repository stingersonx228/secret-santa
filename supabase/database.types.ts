// Сгенерировано из проекта Supabase qbqnyujgkdqlrweylwmr (схема public). Руками не править:
// после каждой миграции полоса A перегенерирует файл.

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
      assignments: {
        Row: {
          bought_at: string | null
          chat_id: string
          created_at: string
          giver_member_id: string
          group_id: string
          id: string
          received_at: string | null
          receiver_member_id: string
          revealed_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          bought_at?: string | null
          chat_id: string
          created_at?: string
          giver_member_id: string
          group_id: string
          id?: string
          received_at?: string | null
          receiver_member_id: string
          revealed_at?: string | null
          status?: string
        }
        Update: {
          bought_at?: string | null
          chat_id?: string
          created_at?: string
          giver_member_id?: string
          group_id?: string
          id?: string
          received_at?: string | null
          receiver_member_id?: string
          revealed_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_giver_member_id_fkey"
            columns: ["giver_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_receiver_member_id_fkey"
            columns: ["receiver_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_reads: {
        Row: {
          chat_id: string
          last_read_at: string
          side: string
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          last_read_at?: string
          side: string
        }
        Update: {
          chat_id?: string
          last_read_at?: string
          side?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_reads_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["id"]
          },
        ]
      }
      chats: {
        Row: {
          created_at: string
          group_id: string
          id: string
          receiver_member_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          receiver_member_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          receiver_member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chats_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chats_receiver_member_id_fkey"
            columns: ["receiver_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      exclusion_set_members: {
        Row: {
          member_id: string
          set_id: string
        }
        ComputedFields: never
        Insert: {
          member_id: string
          set_id: string
        }
        Update: {
          member_id?: string
          set_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exclusion_set_members_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exclusion_set_members_set_id_fkey"
            columns: ["set_id"]
            isOneToOne: false
            referencedRelation: "exclusion_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      exclusion_sets: {
        Row: {
          created_at: string
          group_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exclusion_sets_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_invites: {
        Row: {
          created_at: string
          created_by: string | null
          email: string
          email_sent_at: string | null
          group_id: string
          id: string
          joined_at: string | null
          joined_member_id: string | null
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          email: string
          email_sent_at?: string | null
          group_id: string
          id?: string
          joined_at?: string | null
          joined_member_id?: string | null
          name?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string
          email_sent_at?: string | null
          group_id?: string
          id?: string
          joined_at?: string | null
          joined_member_id?: string | null
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_invites_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_invites_joined_member_id_fkey"
            columns: ["joined_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          budget_amount: number
          budget_currency: string
          created_at: string
          draw_at: string
          draw_failed_at: string | null
          drawn_at: string | null
          exchange_at: string
          hide_recipient: boolean
          id: string
          invite_code: string
          is_sandbox: boolean
          name: string
          owner_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          budget_amount: number
          budget_currency: string
          created_at?: string
          draw_at: string
          draw_failed_at?: string | null
          drawn_at?: string | null
          exchange_at: string
          hide_recipient?: boolean
          id?: string
          invite_code: string
          is_sandbox?: boolean
          name: string
          owner_id?: string | null
          status?: string
        }
        Update: {
          budget_amount?: number
          budget_currency?: string
          created_at?: string
          draw_at?: string
          draw_failed_at?: string | null
          drawn_at?: string | null
          exchange_at?: string
          hide_recipient?: boolean
          id?: string
          invite_code?: string
          is_sandbox?: boolean
          name?: string
          owner_id?: string | null
          status?: string
        }
        Relationships: []
      }
      members: {
        Row: {
          group_id: string
          id: string
          joined_at: string
          left_at: string | null
          role: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          group_id: string
          id?: string
          joined_at?: string
          left_at?: string | null
          role?: string
          status?: string
          user_id?: string | null
        }
        Update: {
          group_id?: string
          id?: string
          joined_at?: string
          left_at?: string | null
          role?: string
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          author_role: string
          body: string
          chat_id: string
          client_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          author_role: string
          body: string
          chat_id: string
          client_id: string
          created_at?: string
          id?: string
        }
        Update: {
          author_role?: string
          body?: string
          chat_id?: string
          client_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          dedupe_key: string
          email_attempts: number
          email_sent_at: string | null
          group_id: string | null
          id: string
          kind: string
          link: string | null
          read_at: string | null
          telegram_sent_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          dedupe_key: string
          email_attempts?: number
          email_sent_at?: string | null
          group_id?: string | null
          id?: string
          kind: string
          link?: string | null
          read_at?: string | null
          telegram_sent_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          dedupe_key?: string
          email_attempts?: number
          email_sent_at?: string | null
          group_id?: string | null
          id?: string
          kind?: string
          link?: string | null
          read_at?: string | null
          telegram_sent_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      pool_contributions: {
        Row: {
          amount: number
          created_at: string
          member_id: string
          pool_id: string
          transferred_at: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          member_id: string
          pool_id: string
          transferred_at?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          member_id?: string
          pool_id?: string
          transferred_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pool_contributions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pool_contributions_pool_id_fkey"
            columns: ["pool_id"]
            isOneToOne: false
            referencedRelation: "pools"
            referencedColumns: ["id"]
          },
        ]
      }
      pools: {
        Row: {
          created_at: string
          creator_member_id: string | null
          currency: string
          group_id: string
          id: string
          note: string | null
          recipient_member_id: string | null
          recipient_name: string | null
          status: string
          target_amount: number
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          creator_member_id?: string | null
          currency: string
          group_id: string
          id?: string
          note?: string | null
          recipient_member_id?: string | null
          recipient_name?: string | null
          status?: string
          target_amount: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          creator_member_id?: string | null
          currency?: string
          group_id?: string
          id?: string
          note?: string | null
          recipient_member_id?: string | null
          recipient_name?: string | null
          status?: string
          target_amount?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pools_creator_member_id_fkey"
            columns: ["creator_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pools_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pools_recipient_member_id_fkey"
            columns: ["recipient_member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string
          id: string
          locale: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          id: string
          locale?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          id?: string
          locale?: string
        }
        Relationships: []
      }
      telegram_links: {
        Row: {
          chat_id: number
          linked_at: string
          user_id: string
        }
        Insert: {
          chat_id: number
          linked_at?: string
          user_id: string
        }
        Update: {
          chat_id?: number
          linked_at?: string
          user_id?: string
        }
        Relationships: []
      }
      thanks: {
        Row: {
          body: string
          chat_id: string
          created_at: string
          photo_path: string | null
          updated_at: string
        }
        Insert: {
          body: string
          chat_id: string
          created_at?: string
          photo_path?: string | null
          updated_at?: string
        }
        Update: {
          body?: string
          chat_id?: string
          created_at?: string
          photo_path?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      wishlist_items: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          image_url: string | null
          brand: string | null
          currency: string | null
          price: number | null
          specs: Json | null
          member_id: string
          position: number
          price_text: string | null
          title: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          brand?: string | null
          currency?: string | null
          price?: number | null
          specs?: Json | null
          member_id: string
          position?: number
          price_text?: string | null
          title: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          brand?: string | null
          currency?: string | null
          price?: number | null
          specs?: Json | null
          member_id?: string
          position?: number
          price_text?: string | null
          title?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wishlist_items_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      wishlists: {
        Row: {
          do_not_gift: string
          member_id: string
          sizes: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          do_not_gift?: string
          member_id: string
          sizes?: string
          updated_at?: string
        }
        Update: {
          do_not_gift?: string
          member_id?: string
          sizes?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wishlists_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: true
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      api_rate_hit: {
        Args: { p_kind: string }
        Returns: boolean
      }
      add_exclusion: {
        Args: { p_group_id: string; p_member_ids: string[] }
        Returns: string
      }
      create_group: {
        Args: {
          p_budget_amount: number
          p_budget_currency: string
          p_draw_at: string
          p_exchange_at: string
          p_hide_recipient?: boolean
          p_name: string
        }
        Returns: {
          budget_amount: number
          budget_currency: string
          created_at: string
          draw_at: string
          draw_failed_at: string | null
          drawn_at: string | null
          exchange_at: string
          hide_recipient: boolean
          id: string
          invite_code: string
          is_sandbox: boolean
          name: string
          owner_id: string | null
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "groups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_sandbox: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      create_pool: {
        Args: {
          p_group_id: string
          p_note?: string
          p_recipient_member_id?: string
          p_recipient_name?: string
          p_target_amount: number
          p_title: string
        }
        Returns: string
      }
      delete_group: { Args: { p_group_id: string }; Returns: undefined }
      delete_my_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      draw_check: {
        Args: { p_group_id: string }
        Returns: {
          blocked_member_ids: string[]
          feasible: boolean
          participant_count: number
          small_group_warning: boolean
        }[]
      }
      get_group_invites: {
        Args: { p_group_id: string }
        Returns: {
          created_at: string
          email: string
          invite_id: string
          joined_at: string | null
          name: string
          status: string
        }[]
      }
      get_group_members: {
        Args: { p_group_id: string }
        Returns: {
          avatar_url: string
          display_name: string
          is_me: boolean
          member_id: string
          role: string
          status: string
          wishlist_filled: boolean
        }[]
      }
      get_group_pools: {
        Args: { p_group_id: string }
        Returns: {
          can_manage: boolean
          contributor_count: number
          created_at: string
          creator_member_id: string | null
          creator_name: string | null
          currency: string
          my_amount: number | null
          my_transferred_at: string | null
          note: string | null
          pledged_total: number
          pool_id: string
          recipient_member_id: string | null
          recipient_name: string | null
          status: string
          target_amount: number
          title: string
          transferred_total: number
        }[]
      }
      get_group_progress: {
        Args: { p_group_id: string }
        Returns: {
          bought: number
          received: number
          total: number
        }[]
      }
      get_invite_preview: {
        Args: { p_code: string }
        Returns: {
          already_member: boolean
          group_id: string
          member_count: number
          name: string
          status: string
        }[]
      }
      get_my_assignment: {
        Args: { p_group_id: string }
        Returns: {
          assignment_id: string
          bought: boolean
          chat_id: string
          received: boolean
          receiver_avatar_url: string | null
          receiver_display_name: string | null
          receiver_member_id: string | null
          recipient_hidden: boolean
          revealed: boolean
          status: string
        }[]
      }
      get_my_groups: {
        Args: Record<PropertyKey, never>
        Returns: {
          budget_amount: number
          budget_currency: string
          draw_at: string
          exchange_at: string
          group_id: string
          has_assignment: boolean
          member_count: number
          my_role: string
          name: string
          status: string
        }[]
      }
      get_my_member_id: { Args: { p_group_id: string }; Returns: string }
      get_pool_contributions: {
        Args: { p_group_id: string }
        Returns: {
          amount: number
          avatar_url: string | null
          display_name: string | null
          is_me: boolean
          member_id: string
          pool_id: string
          transferred_at: string | null
        }[]
      }
      get_reveals: {
        Args: { p_group_id: string }
        Returns: {
          giver_avatar_url: string
          giver_display_name: string
          giver_member_id: string
          receiver_avatar_url: string
          receiver_display_name: string
          receiver_member_id: string
          revealed_at: string
        }[]
      }
      get_incoming_shipment: {
        Args: { p_group_id: string }
        Returns: {
          pickup_code: string
          sent_at: string
          service: string
          tracking: string
        }[]
      }
      get_my_delivery_point: {
        Args: { p_group_id: string }
        Returns: {
          point: string
          updated_at: string
        }[]
      }
      get_recipient_delivery: {
        Args: { p_group_id: string }
        Returns: {
          pickup_code: string | null
          point: string | null
          point_updated_at: string | null
          sent_at: string | null
          service: string | null
          tracking: string | null
        }[]
      }
      get_recipient_wishlist: {
        Args: { p_group_id: string }
        Returns: {
          do_not_gift: string
          items: Json
          sizes: string
        }[]
      }
      get_santa_chat: {
        Args: { p_group_id: string }
        Returns: {
          chat_id: string
          received: boolean
          santa_left: boolean
        }[]
      }
      get_unread_counts: {
        Args: { p_group_id: string }
        Returns: {
          as_recipient: number
          as_santa: number
        }[]
      }
      import_group_invites: {
        Args: { p_group_id: string; p_text: string }
        Returns: {
          added: number
          already_invited: number
          already_member: number
          duplicates: number
          errors: Json
        }[]
      }
      join_group: {
        Args: { p_code: string }
        Returns: {
          already_member: boolean
          group_id: string
        }[]
      }
      leave_group: { Args: { p_group_id: string }; Returns: undefined }
      list_exclusions: {
        Args: { p_group_id: string }
        Returns: {
          member_ids: string[]
          set_id: string
        }[]
      }
      mark_chat_read: { Args: { p_chat_id: string }; Returns: undefined }
      mark_notifications_read: { Args: { p_ids?: string[] }; Returns: number }
      pledge_to_pool: {
        Args: { p_amount: number; p_pool_id: string }
        Returns: undefined
      }
      remove_exclusion: { Args: { p_set_id: string }; Returns: undefined }
      remove_group_invite: { Args: { p_invite_id: string }; Returns: undefined }
      remove_member: {
        Args: { p_group_id: string; p_member_id: string }
        Returns: undefined
      }
      reveal_my_pair: { Args: { p_group_id: string }; Returns: undefined }
      run_draw: {
        Args: { p_group_id: string }
        Returns: {
          drawn_at: string
          participant_count: number
          status: string
        }[]
      }
      reset_demo: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      sandbox_skip_to_exchange: {
        Args: { p_group_id: string }
        Returns: undefined
      }
      send_thanks: {
        Args: { p_body: string; p_chat_id: string; p_photo_path?: string }
        Returns: {
          body: string
          chat_id: string
          created_at: string
          photo_path: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "thanks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      send_message: {
        Args: { p_body: string; p_chat_id: string; p_client_id: string }
        Returns: {
          author_role: string
          body: string
          chat_id: string
          client_id: string
          created_at: string
          id: string
        }
        SetofOptions: {
          from: "*"
          to: "messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_bought: {
        Args: { p_group_id: string; p_value: boolean }
        Returns: undefined
      }
      set_contribution_transferred: {
        Args: { p_pool_id: string; p_transferred: boolean }
        Returns: undefined
      }
      set_pool_status: {
        Args: { p_pool_id: string; p_status: string }
        Returns: undefined
      }
      set_my_delivery_point: {
        Args: { p_group_id: string; p_point: string }
        Returns: undefined
      }
      set_received: {
        Args: { p_group_id: string; p_value: boolean }
        Returns: undefined
      }
      set_shipment: {
        Args: {
          p_group_id: string
          p_pickup_code: string
          p_service: string
          p_tracking: string
        }
        Returns: undefined
      }
      telegram_link: {
        Args: { p_chat_id: number; p_secret: string; p_token: string }
        Returns: string
      }
      telegram_link_token: { Args: Record<PropertyKey, never>; Returns: string }
      telegram_unlink: { Args: Record<PropertyKey, never>; Returns: boolean }
      telegram_unlink_chat: {
        Args: { p_chat_id: number; p_secret: string }
        Returns: string | null
      }
      transfer_ownership: {
        Args: { p_group_id: string; p_member_id: string }
        Returns: undefined
      }
      update_group: {
        Args: {
          p_budget_amount?: number
          p_budget_currency?: string
          p_draw_at?: string
          p_exchange_at?: string
          p_group_id: string
          p_hide_recipient?: boolean
          p_name?: string
        }
        Returns: {
          budget_amount: number
          budget_currency: string
          created_at: string
          draw_at: string
          draw_failed_at: string | null
          drawn_at: string | null
          exchange_at: string
          hide_recipient: boolean
          id: string
          invite_code: string
          is_sandbox: boolean
          name: string
          owner_id: string | null
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "groups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      withdraw_contribution: {
        Args: { p_pool_id: string }
        Returns: undefined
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
