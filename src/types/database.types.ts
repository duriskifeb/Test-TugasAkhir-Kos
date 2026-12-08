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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      bookings: {
        Row: {
          user_id: string | null
          rent_period: string | null
          rent_count: number | null
          period_price: number | null
          total_price: number | null
          unique_code: number | null
          amount_payable: number | null
          proof_path: string | null
          proof_submitted_at: string | null
          room_name_snapshot: string
          room_price_snapshot: number
          boarding_house_name_snapshot: string
          id: string
          boarding_house_id: string
          room_id: string
          renter_name: string
          renter_phone: string
          renter_email: string | null
          planned_check_in: string
          additional_notes: string | null
          status: "pending" | "approved" | "rejected"
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id?: string | null
          rent_period?: string | null
          rent_count?: number | null
          period_price?: number | null
          total_price?: number | null
          unique_code?: number | null
          amount_payable?: number | null
          proof_path?: string | null
          proof_submitted_at?: string | null
          room_name_snapshot?: string
          room_price_snapshot?: number
          boarding_house_name_snapshot?: string
          id?: string
          boarding_house_id: string
          room_id: string
          renter_name: string
          renter_phone: string
          renter_email?: string | null
          planned_check_in: string
          additional_notes?: string | null
          status?: "pending" | "approved" | "rejected"
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string | null
          rent_period?: string | null
          rent_count?: number | null
          period_price?: number | null
          total_price?: number | null
          unique_code?: number | null
          amount_payable?: number | null
          proof_path?: string | null
          proof_submitted_at?: string | null
          room_name_snapshot?: string
          room_price_snapshot?: number
          boarding_house_name_snapshot?: string
          id?: string
          boarding_house_id?: string
          room_id?: string
          renter_name?: string
          renter_phone?: string
          renter_email?: string | null
          planned_check_in?: string
          additional_notes?: string | null
          status?: "pending" | "approved" | "rejected"
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_boarding_house_id_fkey"
            columns: ["boarding_house_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          }
        ]
      }
      maintenance_requests: {
        Row: {
          reporter_user_id: string | null
          room_name_snapshot: string | null
          created_at: string
          description: string
          id: string
          reported_by: string
          room_id: string | null
          status: string
          tenant_id: string
          title: string
        }
        Insert: {
          reporter_user_id?: string | null
          room_name_snapshot?: string | null
          created_at?: string
          description: string
          id?: string
          reported_by: string
          room_id?: string | null
          status?: string
          tenant_id?: string
          profile_id?: string
          title: string
        }
        Update: {
          reporter_user_id?: string | null
          room_name_snapshot?: string | null
          created_at?: string
          description?: string
          id?: string
          reported_by?: string
          room_id?: string | null
          status?: string
          tenant_id?: string
          profile_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_requests_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      location_handoffs: {
        Row: {
          accuracy: number | null
          created_at: string
          expires_at: string
          id: string
          latitude: number | null
          longitude: number | null
          owner_id: string
          token: string
          used: boolean
        }
        Insert: {
          accuracy?: number | null
          created_at?: string
          expires_at?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          owner_id: string
          token: string
          used?: boolean
        }
        Update: {
          accuracy?: number | null
          created_at?: string
          expires_at?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          owner_id?: string
          token?: string
          used?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "location_handoffs_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      page_sections: {
        Row: {
          content: Json
          created_at: string
          id: string
          order_index: number
          section_type: string
          tenant_id: string
        }
        Insert: {
          content?: Json
          created_at?: string
          id?: string
          order_index: number
          section_type: string
          tenant_id: string
        }
        Update: {
          content?: Json
          created_at?: string
          id?: string
          order_index?: number
          section_type?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "page_sections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          proof_submitted_at: string | null
          proof_rejected_at: string | null
          proof_path: string | null
          unique_code: number | null
          renter_name_snapshot: string
          room_name_snapshot: string | null
          amount: number
          created_at: string
          due_date: string
          id: string
          paid_at: string | null
          renter_id: string
          status: string
          tenant_id: string
        }
        Insert: {
          proof_submitted_at?: string | null
          proof_rejected_at?: string | null
          proof_path?: string | null
          unique_code?: number | null
          renter_name_snapshot?: string
          room_name_snapshot?: string | null
          amount: number
          created_at?: string
          due_date: string
          id?: string
          paid_at?: string | null
          renter_id: string
          status?: string
          tenant_id?: string
          boarding_house_id?: string
        }
        Update: {
          proof_submitted_at?: string | null
          proof_rejected_at?: string | null
          proof_path?: string | null
          unique_code?: number | null
          renter_name_snapshot?: string
          room_name_snapshot?: string | null
          amount?: number
          created_at?: string
          due_date?: string
          id?: string
          paid_at?: string | null
          renter_id?: string
          status?: string
          tenant_id?: string
          boarding_house_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_renter_id_fkey"
            columns: ["renter_id"]
            isOneToOne: false
            referencedRelation: "renters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          }
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          is_suspended: boolean | null
          phone: string | null
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string | null
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          is_suspended?: boolean | null
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          is_suspended?: boolean | null
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string | null
        }
        Relationships: []
      }
      renters: {
        Row: {
          user_id: string | null
          rent_period: string | null
          check_out_date: string | null
          room_name_snapshot: string | null
          monthly_rent_snapshot: number | null
          check_in_date: string
          created_at: string
          full_name: string
          id: string
          phone_number: string | null
          room_id: string | null
          status: string
          tenant_id: string
        }
        Insert: {
          user_id?: string | null
          rent_period?: string | null
          check_out_date?: string | null
          room_name_snapshot?: string | null
          monthly_rent_snapshot?: number | null
          check_in_date: string
          created_at?: string
          full_name: string
          id?: string
          phone_number?: string | null
          room_id?: string | null
          status?: string
          tenant_id?: string
          boarding_house_id?: string
        }
        Update: {
          user_id?: string | null
          rent_period?: string | null
          check_out_date?: string | null
          room_name_snapshot?: string | null
          monthly_rent_snapshot?: number | null
          check_in_date?: string
          created_at?: string
          full_name?: string
          id?: string
          phone_number?: string | null
          room_id?: string | null
          status?: string
          tenant_id?: string
          boarding_house_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "renters_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renters_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          floor: number | null
          map_slot: number | null
          map_row: number | null
          map_col: number | null
          price_daily: number | null
          price_weekly: number | null
          price_yearly: number | null
          deleted_at: string | null
          boarding_house_id: string
          created_at: string
          facilities: Json | null
          room_type: string | null
          tenant_type: string | null
          size_length: number | null
          size_width: number | null
          id: string
          name: string
          price: number
          status: Database["public"]["Enums"]["room_status"]
        }
        Insert: {
          floor?: number | null
          map_slot?: number | null
          map_row?: number | null
          map_col?: number | null
          price_daily?: number | null
          price_weekly?: number | null
          price_yearly?: number | null
          deleted_at?: string | null
          boarding_house_id: string
          created_at?: string
          facilities?: Json | null
          room_type?: string | null
          tenant_type?: string | null
          size_length?: number | null
          size_width?: number | null
          id?: string
          name: string
          price: number
          status?: Database["public"]["Enums"]["room_status"]
        }
        Update: {
          floor?: number | null
          map_slot?: number | null
          map_row?: number | null
          map_col?: number | null
          price_daily?: number | null
          price_weekly?: number | null
          price_yearly?: number | null
          deleted_at?: string | null
          boarding_house_id?: string
          created_at?: string
          facilities?: Json | null
          room_type?: string | null
          tenant_type?: string | null
          size_length?: number | null
          size_width?: number | null
          id?: string
          name?: string
          price?: number
          status?: Database["public"]["Enums"]["room_status"]
        }
        Relationships: [
          {
            foreignKeyName: "rooms_boarding_house_id_fkey"
            columns: ["boarding_house_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_staffs: {
        Row: {
          created_at: string
          email: string
          id: string
          name: string
          phone: string | null
          status: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          name?: string
          phone?: string | null
          status?: string
          tenant_id?: string
          profile_id?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          name?: string
          phone?: string | null
          status?: string
          tenant_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_staffs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          address: string | null
          sku_document_path: string | null
          landmark: string | null
          latitude: number | null
          location_accuracy: number | null
          location_source: string | null
          location_updated_at: string | null
          longitude: number | null
          facilities: Json | null
          rules: Json | null
          created_at: string
          description: string | null
          id: string
          logo_url: string | null
          name: string
          owner_id: string
          plan: string
          status: string | null
          revision_note: string | null
          revision_fields: string[]
          rent_daily_enabled: boolean
          rent_weekly_enabled: boolean
          subdomain: string | null
          theme: Json
        }
        Insert: {
          address?: string | null
          sku_document_path?: string | null
          landmark?: string | null
          latitude?: number | null
          location_accuracy?: number | null
          location_source?: string | null
          location_updated_at?: string | null
          longitude?: number | null
          facilities?: Json | null
          rules?: Json | null
          created_at?: string
          description?: string | null
          id?: string
          logo_url?: string | null
          name: string
          owner_id: string
          plan?: string
          status?: string | null
          revision_note?: string | null
          revision_fields?: string[]
          rent_daily_enabled?: boolean
          rent_weekly_enabled?: boolean
          subdomain?: string | null
          theme?: Json
        }
        Update: {
          address?: string | null
          sku_document_path?: string | null
          landmark?: string | null
          latitude?: number | null
          location_accuracy?: number | null
          location_source?: string | null
          location_updated_at?: string | null
          longitude?: number | null
          facilities?: Json | null
          rules?: Json | null
          created_at?: string
          description?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          owner_id?: string
          plan?: string
          status?: string | null
          revision_note?: string | null
          revision_fields?: string[]
          rent_daily_enabled?: boolean
          rent_weekly_enabled?: boolean
          subdomain?: string | null
          theme?: Json
        }
        Relationships: [
          {
            foreignKeyName: "tenants_owner_id_fkey"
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
      is_admin: { Args: never; Returns: boolean }
      approve_booking: { Args: { p_booking_id: string }; Returns: string }
      create_booking: {
        Args: { p_room_id: string; p_period: string; p_count: number; p_check_in: string; p_name: string; p_phone: string }
        Returns: string
      }
      submit_payment_proof: { Args: { p_booking_id: string; p_path: string }; Returns: undefined }
      held_rooms: { Args: { p_tenant_id: string }; Returns: string[] }
      can_book: { Args: never; Returns: boolean }
      closed_kos: { Args: never; Returns: string[] }
      save_room_layout: { Args: { p_tenant_id: string; p_rooms: Json }; Returns: undefined }
      setup_boarding_house_types: { Args: { p_data: Json }; Returns: string }
      resubmit_tenant_revision_types: { Args: { p_tenant_id: string; p_data: Json }; Returns: undefined }
      update_my_profile: { Args: { p_name: string; p_phone: string }; Returns: undefined }
      kos_contact: { Args: { p_tenant_id: string }; Returns: string | null }
      kos_has_contact: { Args: { p_tenant_id: string }; Returns: boolean }
      submit_bill_proof: { Args: { p_payment_id: string; p_path: string }; Returns: undefined }
      submit_complaint: { Args: { p_renter_id: string; p_title: string; p_description: string }; Returns: string }
      is_staff_invited: { Args: { p_email: string }; Returns: boolean }
      activate_staff_invitation: { Args: never; Returns: boolean }
      setup_boarding_house: { Args: { p_data: Json }; Returns: string }
      resubmit_tenant_revision: { Args: { p_tenant_id: string; p_data: Json }; Returns: undefined }
      submit_location_handoff: {
        Args: { p_token: string; p_lat: number; p_lng: number; p_accuracy: number }
        Returns: undefined
      }
    }
    Enums: {
      room_status: "available" | "occupied" | "maintenance"
      user_role: "admin" | "owner" | "staff" | "renter"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      room_status: ["available", "occupied", "maintenance"],
      user_role: ["admin", "owner", "staff", "renter"],
    },
  },
} as const
