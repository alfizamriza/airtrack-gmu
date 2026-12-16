export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      agent_recruits: {
        Row: {
          agent_name: string
          agent_phone: string
          area_id: number | null
          created_at: string
          id: number
          note: string | null
          recruited_at: string
          sales_id: string
          status: Database["public"]["Enums"]["agent_recruit_status"]
          updated_at: string
          verified_at: string | null
          verified_by: string | null
        }
        Insert: {
          agent_name: string
          agent_phone: string
          area_id?: number | null
          created_at?: string
          id?: never
          note?: string | null
          recruited_at?: string
          sales_id: string
          status?: Database["public"]["Enums"]["agent_recruit_status"]
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          agent_name?: string
          agent_phone?: string
          area_id?: number | null
          created_at?: string
          id?: never
          note?: string | null
          recruited_at?: string
          sales_id?: string
          status?: Database["public"]["Enums"]["agent_recruit_status"]
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agent_recruits_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_recruits_sales_id_fkey"
            columns: ["sales_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_recruits_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          description: string | null
          key: string
          value: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          key: string
          value: string
        }
        Update: {
          description?: string | null
          key?: string
          value?: string
        }
        Relationships: []
      }
      areas: {
        Row: {
          center_lat: number | null
          center_lng: number | null
          created_at: string
          id: number
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          center_lat?: number | null
          center_lng?: number | null
          created_at?: string
          id?: never
          name: string
          sort_order?: number
        }
        Update: {
          center_lat?: number | null
          center_lng?: number | null
          created_at?: string
          id?: never
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      asms: {
        Row: {
          asm_code: string
          asm_name: string
          bsm_code: string | null
          bsm_name: string | null
          created_at: string
          id: number
        }
        ComputedFields: never
        Insert: {
          asm_code: string
          asm_name: string
          bsm_code?: string | null
          bsm_name?: string | null
          created_at?: string
          id?: never
        }
        Update: {
          asm_code?: string
          asm_name?: string
          bsm_code?: string | null
          bsm_name?: string | null
          created_at?: string
          id?: never
        }
        Relationships: []
      }
      city_area_map: {
        Row: {
          area_id: number
          city_name: string
          created_at: string
          id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area_id: number
          city_name: string
          created_at?: string
          id?: never
          updated_at?: string
        }
        Update: {
          area_id?: number
          city_name?: string
          created_at?: string
          id?: never
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "city_area_map_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
        ]
      }
      device_movements: {
        Row: {
          actor_id: string | null
          created_at: string
          device_id: number
          from_status: Database["public"]["Enums"]["device_status"] | null
          from_user_id: string | null
          id: number
          lat: number | null
          lng: number | null
          note: string | null
          photo_path: string | null
          to_status: Database["public"]["Enums"]["device_status"] | null
          to_user_id: string | null
          type: Database["public"]["Enums"]["movement_type"]
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          device_id: number
          from_status?: Database["public"]["Enums"]["device_status"] | null
          from_user_id?: string | null
          id?: never
          lat?: number | null
          lng?: number | null
          note?: string | null
          photo_path?: string | null
          to_status?: Database["public"]["Enums"]["device_status"] | null
          to_user_id?: string | null
          type: Database["public"]["Enums"]["movement_type"]
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          device_id?: number
          from_status?: Database["public"]["Enums"]["device_status"] | null
          from_user_id?: string | null
          id?: never
          lat?: number | null
          lng?: number | null
          note?: string | null
          photo_path?: string | null
          to_status?: Database["public"]["Enums"]["device_status"] | null
          to_user_id?: string | null
          type?: Database["public"]["Enums"]["movement_type"]
        }
        Relationships: [
          {
            foreignKeyName: "device_movements_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_movements_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
          {
            foreignKeyName: "device_movements_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_movements_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "v_stale_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_movements_from_user_id_fkey"
            columns: ["from_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_movements_from_user_id_fkey"
            columns: ["from_user_id"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
          {
            foreignKeyName: "device_movements_to_user_id_fkey"
            columns: ["to_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_movements_to_user_id_fkey"
            columns: ["to_user_id"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
        ]
      }
      device_pickups: {
        Row: {
          assigned_to: string | null
          created_at: string
          device_id: number
          field_sale_id: number
          hold_until: string | null
          id: number
          note: string | null
          photo_path: string | null
          picked_at: string | null
          reason: string
          scheduled_at: string | null
          status: Database["public"]["Enums"]["pickup_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          created_at?: string
          device_id: number
          field_sale_id: number
          hold_until?: string | null
          id?: never
          note?: string | null
          photo_path?: string | null
          picked_at?: string | null
          reason: string
          scheduled_at?: string | null
          status?: Database["public"]["Enums"]["pickup_status"]
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          device_id?: number
          field_sale_id?: number
          hold_until?: string | null
          id?: never
          note?: string | null
          photo_path?: string | null
          picked_at?: string | null
          reason?: string
          scheduled_at?: string | null
          status?: Database["public"]["Enums"]["pickup_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_pickups_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_pickups_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
          {
            foreignKeyName: "device_pickups_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_pickups_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "v_stale_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_pickups_field_sale_id_fkey"
            columns: ["field_sale_id"]
            isOneToOne: false
            referencedRelation: "field_sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_pickups_field_sale_id_fkey"
            columns: ["field_sale_id"]
            isOneToOne: false
            referencedRelation: "v_customer_status"
            referencedColumns: ["field_sale_id"]
          },
        ]
      }
      device_requests: {
        Row: {
          created_at: string
          device_id: number
          from_user_id: string
          id: number
          note: string | null
          responded_at: string | null
          responded_by: string | null
          status: Database["public"]["Enums"]["request_status"]
          to_user_id: string | null
          type: Database["public"]["Enums"]["request_type"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id: number
          from_user_id: string
          id?: never
          note?: string | null
          responded_at?: string | null
          responded_by?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          to_user_id?: string | null
          type: Database["public"]["Enums"]["request_type"]
        }
        Update: {
          created_at?: string
          device_id?: number
          from_user_id?: string
          id?: never
          note?: string | null
          responded_at?: string | null
          responded_by?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          to_user_id?: string | null
          type?: Database["public"]["Enums"]["request_type"]
        }
        Relationships: [
          {
            foreignKeyName: "device_requests_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_requests_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "v_stale_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_requests_from_user_id_fkey"
            columns: ["from_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_requests_from_user_id_fkey"
            columns: ["from_user_id"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
          {
            foreignKeyName: "device_requests_responded_by_fkey"
            columns: ["responded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_requests_responded_by_fkey"
            columns: ["responded_by"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
          {
            foreignKeyName: "device_requests_to_user_id_fkey"
            columns: ["to_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_requests_to_user_id_fkey"
            columns: ["to_user_id"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
        ]
      }
      devices: {
        Row: {
          batch_id: number | null
          created_at: string
          holder_id: string | null
          id: number
          imei: string | null
          material_id: number
          serial_number: string
          status: Database["public"]["Enums"]["device_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_id?: number | null
          created_at?: string
          holder_id?: string | null
          id?: never
          imei?: string | null
          material_id: number
          serial_number: string
          status?: Database["public"]["Enums"]["device_status"]
          updated_at?: string
        }
        Update: {
          batch_id?: number | null
          created_at?: string
          holder_id?: string | null
          id?: never
          imei?: string | null
          material_id?: number
          serial_number?: string
          status?: Database["public"]["Enums"]["device_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "devices_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "stock_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devices_holder_id_fkey"
            columns: ["holder_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devices_holder_id_fkey"
            columns: ["holder_id"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
          {
            foreignKeyName: "devices_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["id"]
          },
        ]
      }
      field_sales: {
        Row: {
          address: string | null
          agent_name: string | null
          area_id: number | null
          cancel_reason: string | null
          customer_name: string
          customer_phone: string | null
          device_id: number
          fab_no: string | null
          gps_accuracy_m: number | null
          id: number
          installed_by: string | null
          is_legacy: boolean
          lat: number | null
          lng: number | null
          location_manual: boolean
          match_status: Database["public"]["Enums"]["match_status"]
          nik_last4: string | null
          ownership_type: Database["public"]["Enums"]["ownership_type"]
          photo_device_path: string | null
          photo_house_path: string | null
          plan_id: number | null
          sale_channel: Database["public"]["Enums"]["sale_channel"]
          sale_status: Database["public"]["Enums"]["sale_status"]
          sales_id: string | null
          sold_at: string
          updated_at: string
          village: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          agent_name?: string | null
          area_id?: number | null
          cancel_reason?: string | null
          customer_name: string
          customer_phone?: string | null
          device_id: number
          fab_no?: string | null
          gps_accuracy_m?: number | null
          id?: never
          installed_by?: string | null
          is_legacy?: boolean
          lat?: number | null
          lng?: number | null
          location_manual?: boolean
          match_status?: Database["public"]["Enums"]["match_status"]
          nik_last4?: string | null
          ownership_type?: Database["public"]["Enums"]["ownership_type"]
          photo_device_path?: string | null
          photo_house_path?: string | null
          plan_id?: number | null
          sale_channel?: Database["public"]["Enums"]["sale_channel"]
          sale_status?: Database["public"]["Enums"]["sale_status"]
          sales_id?: string | null
          sold_at?: string
          updated_at?: string
          village?: string | null
        }
        Update: {
          address?: string | null
          agent_name?: string | null
          area_id?: number | null
          cancel_reason?: string | null
          customer_name?: string
          customer_phone?: string | null
          device_id?: number
          fab_no?: string | null
          gps_accuracy_m?: number | null
          id?: never
          installed_by?: string | null
          is_legacy?: boolean
          lat?: number | null
          lng?: number | null
          location_manual?: boolean
          match_status?: Database["public"]["Enums"]["match_status"]
          nik_last4?: string | null
          ownership_type?: Database["public"]["Enums"]["ownership_type"]
          photo_device_path?: string | null
          photo_house_path?: string | null
          plan_id?: number | null
          sale_channel?: Database["public"]["Enums"]["sale_channel"]
          sale_status?: Database["public"]["Enums"]["sale_status"]
          sales_id?: string | null
          sold_at?: string
          updated_at?: string
          village?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "field_sales_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_sales_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_sales_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "v_stale_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_sales_fab_no_fkey"
            columns: ["fab_no"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["fab_no"]
          },
          {
            foreignKeyName: "field_sales_installed_by_fkey"
            columns: ["installed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_sales_installed_by_fkey"
            columns: ["installed_by"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
          {
            foreignKeyName: "field_sales_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_sales_sales_id_fkey"
            columns: ["sales_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_sales_sales_id_fkey"
            columns: ["sales_id"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
        ]
      }
      followups: {
        Row: {
          assigned_to: string
          channel: Database["public"]["Enums"]["followup_channel"] | null
          contacted_at: string | null
          created_at: string
          created_by: string | null
          done_at: string | null
          due_at: string
          field_sale_id: number
          id: number
          next_followup_at: string | null
          notes: string | null
          pickup_id: number | null
          rating: number | null
          result: Database["public"]["Enums"]["followup_result"] | null
          status: Database["public"]["Enums"]["followup_status"]
          ticket_id: number | null
          type: Database["public"]["Enums"]["followup_type"]
        }
        ComputedFields: never
        Insert: {
          assigned_to: string
          channel?: Database["public"]["Enums"]["followup_channel"] | null
          contacted_at?: string | null
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          due_at?: string
          field_sale_id: number
          id?: never
          next_followup_at?: string | null
          notes?: string | null
          pickup_id?: number | null
          rating?: number | null
          result?: Database["public"]["Enums"]["followup_result"] | null
          status?: Database["public"]["Enums"]["followup_status"]
          ticket_id?: number | null
          type: Database["public"]["Enums"]["followup_type"]
        }
        Update: {
          assigned_to?: string
          channel?: Database["public"]["Enums"]["followup_channel"] | null
          contacted_at?: string | null
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          due_at?: string
          field_sale_id?: number
          id?: never
          next_followup_at?: string | null
          notes?: string | null
          pickup_id?: number | null
          rating?: number | null
          result?: Database["public"]["Enums"]["followup_result"] | null
          status?: Database["public"]["Enums"]["followup_status"]
          ticket_id?: number | null
          type?: Database["public"]["Enums"]["followup_type"]
        }
        Relationships: [
          {
            foreignKeyName: "followups_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followups_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
          {
            foreignKeyName: "followups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
          {
            foreignKeyName: "followups_field_sale_id_fkey"
            columns: ["field_sale_id"]
            isOneToOne: false
            referencedRelation: "field_sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followups_field_sale_id_fkey"
            columns: ["field_sale_id"]
            isOneToOne: false
            referencedRelation: "v_customer_status"
            referencedColumns: ["field_sale_id"]
          },
          {
            foreignKeyName: "followups_pickup_id_fkey"
            columns: ["pickup_id"]
            isOneToOne: false
            referencedRelation: "device_pickups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followups_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      import_batches: {
        Row: {
          created_at: string
          file_name: string
          id: number
          imported_by: string | null
          period: string
          rows_matched: number
          rows_total: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          id?: never
          imported_by?: string | null
          period: string
          rows_matched?: number
          rows_total?: number
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: never
          imported_by?: string | null
          period?: string
          rows_matched?: number
          rows_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "import_batches_imported_by_fkey"
            columns: ["imported_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_batches_imported_by_fkey"
            columns: ["imported_by"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
        ]
      }
      materials: {
        Row: {
          created_at: string
          id: number
          material_code: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          material_code: string
          name: string
        }
        Update: {
          created_at?: string
          id?: never
          material_code?: string
          name?: string
        }
        Relationships: []
      }
      mora_return_items: {
        Row: {
          device_id: number
          from_status: Database["public"]["Enums"]["device_status"]
          return_id: number
        }
        ComputedFields: never
        Insert: {
          device_id: number
          from_status: Database["public"]["Enums"]["device_status"]
          return_id: number
        }
        Update: {
          device_id?: number
          from_status?: Database["public"]["Enums"]["device_status"]
          return_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "mora_return_items_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mora_return_items_return_id_fkey"
            columns: ["return_id"]
            isOneToOne: false
            referencedRelation: "mora_returns"
            referencedColumns: ["id"]
          },
        ]
      }
      mora_returns: {
        Row: {
          created_at: string
          created_by: string | null
          device_count: number
          id: number
          note: string | null
          photo_path: string | null
          receiver_name: string
          returned_on: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          device_count?: number
          id?: never
          note?: string | null
          photo_path?: string | null
          receiver_name: string
          returned_on: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          device_count?: number
          id?: never
          note?: string | null
          photo_path?: string | null
          receiver_name?: string
          returned_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "mora_returns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_billings: {
        Row: {
          cpe_status: string | null
          created_at: string
          fab_no: string
          id: number
          import_batch_id: number | null
          invoice_amount: number | null
          invoice_status: string | null
          month_label: string | null
          payment_amount: number | null
          payment_method: string | null
          period: string
          revenue_before_tax: number | null
          service_status: string | null
        }
        ComputedFields: never
        Insert: {
          cpe_status?: string | null
          created_at?: string
          fab_no: string
          id?: never
          import_batch_id?: number | null
          invoice_amount?: number | null
          invoice_status?: string | null
          month_label?: string | null
          payment_amount?: number | null
          payment_method?: string | null
          period: string
          revenue_before_tax?: number | null
          service_status?: string | null
        }
        Update: {
          cpe_status?: string | null
          created_at?: string
          fab_no?: string
          id?: never
          import_batch_id?: number | null
          invoice_amount?: number | null
          invoice_status?: string | null
          month_label?: string | null
          payment_amount?: number | null
          payment_method?: string | null
          period?: string
          revenue_before_tax?: number | null
          service_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "monthly_billings_fab_no_fkey"
            columns: ["fab_no"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["fab_no"]
          },
          {
            foreignKeyName: "monthly_billings_import_batch_id_fkey"
            columns: ["import_batch_id"]
            isOneToOne: false
            referencedRelation: "import_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          created_at: string
          id: number
          is_active: boolean
          name: string
          price_before_tax: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          is_active?: boolean
          name: string
          price_before_tax?: number | null
        }
        Update: {
          created_at?: string
          id?: never
          is_active?: boolean
          name?: string
          price_before_tax?: number | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          area_id: number | null
          asm_id: number | null
          created_at: string
          full_name: string
          id: string
          is_active: boolean
          must_change_password: boolean
          phone: string | null
          role: Database["public"]["Enums"]["user_role"]
          sales_agent_code: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area_id?: number | null
          asm_id?: number | null
          created_at?: string
          full_name: string
          id: string
          is_active?: boolean
          must_change_password?: boolean
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          sales_agent_code?: string | null
          updated_at?: string
        }
        Update: {
          area_id?: number | null
          asm_id?: number | null
          created_at?: string
          full_name?: string
          id?: string
          is_active?: boolean
          must_change_password?: boolean
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          sales_agent_code?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_asm_id_fkey"
            columns: ["asm_id"]
            isOneToOne: false
            referencedRelation: "asms"
            referencedColumns: ["id"]
          },
        ]
      }
      recon_issues: {
        Row: {
          created_at: string
          detail: string | null
          fab_no: string | null
          field_sale_id: number | null
          id: number
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          sn: string | null
          status: Database["public"]["Enums"]["recon_status"]
          type: Database["public"]["Enums"]["recon_type"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          fab_no?: string | null
          field_sale_id?: number | null
          id?: never
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          sn?: string | null
          status?: Database["public"]["Enums"]["recon_status"]
          type: Database["public"]["Enums"]["recon_type"]
        }
        Update: {
          created_at?: string
          detail?: string | null
          fab_no?: string | null
          field_sale_id?: number | null
          id?: never
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          sn?: string | null
          status?: Database["public"]["Enums"]["recon_status"]
          type?: Database["public"]["Enums"]["recon_type"]
        }
        Relationships: [
          {
            foreignKeyName: "recon_issues_fab_no_fkey"
            columns: ["fab_no"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["fab_no"]
          },
          {
            foreignKeyName: "recon_issues_field_sale_id_fkey"
            columns: ["field_sale_id"]
            isOneToOne: false
            referencedRelation: "field_sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recon_issues_field_sale_id_fkey"
            columns: ["field_sale_id"]
            isOneToOne: false
            referencedRelation: "v_customer_status"
            referencedColumns: ["field_sale_id"]
          },
          {
            foreignKeyName: "recon_issues_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recon_issues_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
        ]
      }
      report_periods: {
        Row: {
          period: string
          updated_at: string
          updated_by: string | null
          working_days: number
        }
        ComputedFields: never
        Insert: {
          period: string
          updated_at?: string
          updated_by?: string | null
          working_days: number
        }
        Update: {
          period?: string
          updated_at?: string
          updated_by?: string | null
          working_days?: number
        }
        Relationships: [
          {
            foreignKeyName: "report_periods_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_periods_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
        ]
      }
      report_share_links: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string
          period: string
          revoked_at: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          expires_at?: string
          period: string
          revoked_at?: string | null
          token?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string
          period?: string
          revoked_at?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_share_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_share_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
        ]
      }
      sales_targets: {
        Row: {
          period: string
          sales_id: string
          target: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          period: string
          sales_id: string
          target: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          period?: string
          sales_id?: string
          target?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_targets_sales_id_fkey"
            columns: ["sales_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_targets_sales_id_fkey"
            columns: ["sales_id"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
          {
            foreignKeyName: "sales_targets_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_targets_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
        ]
      }
      stock_batches: {
        Row: {
          created_at: string
          created_by: string | null
          id: number
          note: string | null
          po_number: string
          qty_expected: number
          received_at: string
          status: Database["public"]["Enums"]["batch_status"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: never
          note?: string | null
          po_number: string
          qty_expected: number
          received_at?: string
          status?: Database["public"]["Enums"]["batch_status"]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: never
          note?: string | null
          po_number?: string
          qty_expected?: number
          received_at?: string
          status?: Database["public"]["Enums"]["batch_status"]
        }
        Relationships: [
          {
            foreignKeyName: "stock_batches_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_batches_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
        ]
      }
      stock_snapshots: {
        Row: {
          id: number
          period: string
          status: Database["public"]["Enums"]["device_status"]
          taken_at: string
          total: number
        }
        Insert: {
          id?: never
          period: string
          status: Database["public"]["Enums"]["device_status"]
          taken_at?: string
          total?: number
        }
        Update: {
          id?: never
          period?: string
          status?: Database["public"]["Enums"]["device_status"]
          taken_at?: string
          total?: number
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          activation_date: string | null
          asm_code: string | null
          bsm_code: string | null
          city: string | null
          created_at: string
          customer_name_masked: string | null
          delivery_status: string | null
          delivery_type: string | null
          fab_no: string
          import_batch_id: number | null
          imsi: string | null
          msisdn: string | null
          order_date: string | null
          order_id: string | null
          order_status: string | null
          order_type: string | null
          plan: string | null
          sales_agent_code: string | null
          sales_agent_name: string | null
          service_activation_date: string | null
          site_name: string | null
          sn_cpe: string | null
          subscription_id: string | null
          updated_at: string
          work_order_number: string | null
        }
        ComputedFields: never
        Insert: {
          activation_date?: string | null
          asm_code?: string | null
          bsm_code?: string | null
          city?: string | null
          created_at?: string
          customer_name_masked?: string | null
          delivery_status?: string | null
          delivery_type?: string | null
          fab_no: string
          import_batch_id?: number | null
          imsi?: string | null
          msisdn?: string | null
          order_date?: string | null
          order_id?: string | null
          order_status?: string | null
          order_type?: string | null
          plan?: string | null
          sales_agent_code?: string | null
          sales_agent_name?: string | null
          service_activation_date?: string | null
          site_name?: string | null
          sn_cpe?: string | null
          subscription_id?: string | null
          updated_at?: string
          work_order_number?: string | null
        }
        Update: {
          activation_date?: string | null
          asm_code?: string | null
          bsm_code?: string | null
          city?: string | null
          created_at?: string
          customer_name_masked?: string | null
          delivery_status?: string | null
          delivery_type?: string | null
          fab_no?: string
          import_batch_id?: number | null
          imsi?: string | null
          msisdn?: string | null
          order_date?: string | null
          order_id?: string | null
          order_status?: string | null
          order_type?: string | null
          plan?: string | null
          sales_agent_code?: string | null
          sales_agent_name?: string | null
          service_activation_date?: string | null
          site_name?: string | null
          sn_cpe?: string | null
          subscription_id?: string | null
          updated_at?: string
          work_order_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_import_batch_id_fkey"
            columns: ["import_batch_id"]
            isOneToOne: false
            referencedRelation: "import_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      tickets: {
        Row: {
          admin_note: string | null
          category: Database["public"]["Enums"]["ticket_category"]
          cpe_light_other: string | null
          cpe_light_photo_path: string | null
          cpe_lights: string[]
          created_at: string
          created_by: string | null
          description: string
          device_id: number | null
          field_sale_id: number
          id: number
          photo_path: string | null
          reopen_count: number
          resolved_at: string | null
          speedtest_download_mbps: number | null
          speedtest_note: string | null
          speedtest_photo_path: string | null
          speedtest_ping_ms: number | null
          speedtest_upload_mbps: number | null
          status: Database["public"]["Enums"]["ticket_status"]
          updated_at: string
          webgui_note: string | null
          webgui_photo_path: string | null
          reported_by_customer: boolean
          reporter_name: string | null
          reporter_phone: string | null
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          category: Database["public"]["Enums"]["ticket_category"]
          cpe_light_other?: string | null
          cpe_light_photo_path?: string | null
          cpe_lights?: string[]
          created_at?: string
          created_by?: string | null
          description: string
          device_id?: number | null
          field_sale_id: number
          id?: never
          photo_path?: string | null
          reopen_count?: number
          resolved_at?: string | null
          speedtest_download_mbps?: number | null
          speedtest_note?: string | null
          speedtest_photo_path?: string | null
          speedtest_ping_ms?: number | null
          speedtest_upload_mbps?: number | null
          status?: Database["public"]["Enums"]["ticket_status"]
          updated_at?: string
          webgui_note?: string | null
          webgui_photo_path?: string | null
          reported_by_customer?: boolean
          reporter_name?: string | null
          reporter_phone?: string | null
        }
        Update: {
          admin_note?: string | null
          category?: Database["public"]["Enums"]["ticket_category"]
          cpe_light_other?: string | null
          cpe_light_photo_path?: string | null
          cpe_lights?: string[]
          created_at?: string
          created_by?: string | null
          description?: string
          device_id?: number | null
          field_sale_id?: number
          id?: never
          photo_path?: string | null
          reopen_count?: number
          resolved_at?: string | null
          speedtest_download_mbps?: number | null
          speedtest_note?: string | null
          speedtest_photo_path?: string | null
          speedtest_ping_ms?: number | null
          speedtest_upload_mbps?: number | null
          status?: Database["public"]["Enums"]["ticket_status"]
          updated_at?: string
          webgui_note?: string | null
          webgui_photo_path?: string | null
          reported_by_customer?: boolean
          reporter_name?: string | null
          reporter_phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tickets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
          {
            foreignKeyName: "tickets_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "v_stale_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_field_sale_id_fkey"
            columns: ["field_sale_id"]
            isOneToOne: false
            referencedRelation: "field_sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_field_sale_id_fkey"
            columns: ["field_sale_id"]
            isOneToOne: false
            referencedRelation: "v_customer_status"
            referencedColumns: ["field_sale_id"]
          },
        ]
      }
    }
    Views: {
      v_customer_status: {
        Row: {
          area_id: number | null
          billing_period: string | null
          cpe_status: string | null
          customer_name: string
          device_id: number
          device_status: Database["public"]["Enums"]["device_status"]
          fab_no: string | null
          field_sale_id: number
          incomplete: boolean | null
          invoice_status: string | null
          is_legacy: boolean | null
          lat: number | null
          lng: number | null
          map_status: string | null
          match_status: Database["public"]["Enums"]["match_status"]
          open_tickets: number | null
          ownership_type: Database["public"]["Enums"]["ownership_type"]
          sale_channel: Database["public"]["Enums"]["sale_channel"]
          sales_id: string | null
          serial_number: string
          service_status: string | null
          sold_at: string
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "field_sales_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_sales_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_sales_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "v_stale_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_sales_fab_no_fkey"
            columns: ["fab_no"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["fab_no"]
          },
          {
            foreignKeyName: "field_sales_sales_id_fkey"
            columns: ["sales_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_sales_sales_id_fkey"
            columns: ["sales_id"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
        ]
      }
      v_device_status_counts: {
        Row: {
          status: Database["public"]["Enums"]["device_status"]
          total: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_sales_summary: {
        Row: {
          area_id: number | null
          asm_id: number | null
          followup_hari_ini: number | null
          full_name: string
          modem_dipegang: number | null
          pelanggan: number | null
          pelanggan_cocok: number | null
          sales_agent_code: string | null
          sales_id: string
          tiket_terbuka: number | null
        }
        ComputedFields: never
        Insert: {
          area_id?: number | null
          asm_id?: number | null
          followup_hari_ini?: never
          full_name?: string | null
          modem_dipegang?: never
          pelanggan?: never
          pelanggan_cocok?: never
          sales_agent_code?: string | null
          sales_id?: string | null
          tiket_terbuka?: never
        }
        Update: {
          area_id?: number | null
          asm_id?: number | null
          followup_hari_ini?: never
          full_name?: string | null
          modem_dipegang?: never
          pelanggan?: never
          pelanggan_cocok?: never
          sales_agent_code?: string | null
          sales_id?: string | null
          tiket_terbuka?: never
        }
        Relationships: [
          {
            foreignKeyName: "profiles_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_asm_id_fkey"
            columns: ["asm_id"]
            isOneToOne: false
            referencedRelation: "asms"
            referencedColumns: ["id"]
          },
        ]
      }
      v_stale_devices: {
        Row: {
          dibawa_sejak: string | null
          holder_id: string | null
          holder_name: string
          id: number
          serial_number: string
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "devices_holder_id_fkey"
            columns: ["holder_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devices_holder_id_fkey"
            columns: ["holder_id"]
            isOneToOne: false
            referencedRelation: "v_sales_summary"
            referencedColumns: ["sales_id"]
          },
        ]
      }
    }
    Functions: {
      add_recon_issue: {
        Args: {
          p_detail: string
          p_fab_no: string
          p_field_sale_id: number
          p_sn: string
          p_type: Database["public"]["Enums"]["recon_type"]
        }
        Returns: undefined
      }
      cancel_request: { Args: { p_request_id: number }; Returns: undefined }
      cancel_sale: {
        Args: { p_field_sale_id: number; p_reason: string }
        Returns: undefined
      }
      confirm_pickup: {
        Args: {
          p_lat?: number
          p_lng?: number
          p_photo_path?: string
          p_pickup_id: number
          p_sn: string
        }
        Returns: undefined
      }
      daily_checks: { Args: Record<PropertyKey, never>; Returns: undefined }
      fail_pickup: {
        Args: { p_pickup_id: number; p_reason: string }
        Returns: undefined
      }
      handover_devices: {
        Args: { p_sales_id: string; p_sns: string[] }
        Returns: number
      }
      imei_valid: { Args: { p_imei: string }; Returns: boolean }
      admin_record_pickup: {
        Args: { p_note: string; p_photo_path?: string; p_picked_on: string; p_sn: string }
        Returns: undefined
      }
      inspect_returned_device: {
        Args: { p_is_ok: boolean; p_note?: string; p_sn: string }
        Returns: undefined
      }
      is_active_pickup_assignee_for_device: {
        Args: { p_device_id: number }
        Returns: boolean
      }
      is_active_pickup_assignee_for_sale: {
        Args: { p_field_sale_id: number }
        Returns: boolean
      }
      is_active_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_service_stopped: { Args: { p_status: string }; Returns: boolean }
      log_movement: {
        Args: {
          p_device_id: number
          p_from_status: Database["public"]["Enums"]["device_status"]
          p_from_user?: string
          p_lat?: number
          p_lng?: number
          p_note?: string
          p_to_status: Database["public"]["Enums"]["device_status"]
          p_to_user?: string
          p_type: Database["public"]["Enums"]["movement_type"]
        }
        Returns: undefined
      }
      mark_damaged: {
        Args: { p_photo_path: string; p_reason: string; p_sn: string }
        Returns: undefined
      }
      mark_followup_contact: {
        Args: {
          p_channel: Database["public"]["Enums"]["followup_channel"]
          p_followup_id: number
        }
        Returns: undefined
      }
      mark_password_changed: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      normalize_sn: { Args: { p_sn: string }; Returns: string }
      performance_report: { Args: { p_period: string }; Returns: Json }
      performance_report_data: {
        Args: { p_period: string; p_public: boolean }
        Returns: Json
      }
      performance_report_shared: { Args: { p_token: string }; Returns: Json }
      receive_device: {
        Args: {
          p_batch_id: number
          p_imei: string
          p_material_id: number
          p_sn: string
        }
        Returns: number
      }
      receive_return: {
        Args: { p_note?: string; p_sn: string }
        Returns: undefined
      }
      reconcile_import: { Args: { p_create_legacy?: boolean; p_import_batch_id: number }; Returns: Json }
      record_followup: {
        Args: {
          p_channel: Database["public"]["Enums"]["followup_channel"]
          p_followup_id: number
          p_next_date?: string
          p_notes?: string
          p_rating?: number
          p_result: Database["public"]["Enums"]["followup_result"]
          p_will_renew?: boolean
        }
        Returns: undefined
      }
      request_return: {
        Args: { p_note?: string; p_sn: string }
        Returns: number
      }
      request_transfer: {
        Args: { p_note?: string; p_sn: string; p_to_user: string }
        Returns: number
      }
      resolve_recon_issue: {
        Args: { p_apply?: boolean; p_issue_id: number; p_note: string }
        Returns: undefined
      }
      respond_transfer: {
        Args: { p_accept: boolean; p_request_id: number }
        Returns: undefined
      }
      return_to_mora: {
        Args: {
          p_note?: string
          p_photo_path?: string
          p_receiver: string
          p_returned_on: string
          p_sns: string[]
        }
        Returns: number
      }
      sell_device: {
        Args: {
          p_address: string
          p_agent_name?: string
          p_area_id: number
          p_customer_name: string
          p_customer_phone: string
          p_gps_accuracy: number
          p_lat: number
          p_lng: number
          p_location_manual: boolean
          p_nik_last4: string
          p_ownership: Database["public"]["Enums"]["ownership_type"]
          p_photo_device_path: string
          p_photo_house_path: string
          p_plan_id: number
          p_sale_channel?: Database["public"]["Enums"]["sale_channel"]
          p_sn: string
          p_village: string
        }
        Returns: number
      }
      setting_int: {
        Args: { p_default: number; p_key: string }
        Returns: number
      }
      swap_device: {
        Args: {
          p_field_sale_id: number
          p_new_sn: string
          p_note: string
          p_photo_device_path: string
          p_ticket_id?: number
        }
        Returns: undefined
      }
      swap_out_device: {
        Args: { p_field_sale_id: number; p_note: string }
        Returns: undefined
      }
    }
    Enums: {
      agent_recruit_status: "calon" | "terverifikasi" | "ditolak"
      batch_status: "terbuka" | "selesai"
      device_status:
        | "gudang"
        | "dibawa"
        | "terjual"
        | "aktif"
        | "retur_pelanggan"
        | "rusak"
        | "dikembalikan_mora"
      followup_channel: "wa" | "telepon" | "kunjungan"
      followup_result: "respon" | "tidak_respon" | "sudah_bisa" | "belum_bisa"
      followup_status: "terjadwal" | "selesai"
      followup_type:
        | "cek_instalasi"
        | "sapa"
        | "reminder_bayar"
        | "konfirmasi_perbaikan"
        | "tawar_perpanjangan"
      match_status: "menunggu" | "cocok" | "beda"
      movement_type:
        | "masuk"
        | "keluar"
        | "transfer"
        | "retur"
        | "terjual"
        | "batal_jual"
        | "aktif"
        | "tarik"
        | "cek_layak"
        | "rusak"
        | "pindah_pelanggan"
        | "kembali_mora"
      ownership_type: "sewa" | "beli"
      pickup_status:
        "perlu_ditarik" | "dijadwalkan" | "ditarik" | "batal" | "gagal"
      recon_status: "terbuka" | "selesai"
      recon_type:
        | "sn_asing"
        | "belum_diinput"
        | "sales_beda"
        | "belum_di_laporan"
        | "jenis_beda"
      request_status: "menunggu" | "diterima" | "ditolak" | "batal"
      request_type: "transfer" | "retur"
      sale_channel: "act" | "agen"
      sale_status: "aktif" | "dibatalkan"
      ticket_category:
        | "wifi_tidak_konek"
        | "sinyal_lemah"
        | "lambat"
        | "modem_rusak"
        | "lainnya"
      ticket_status: "baru" | "ditangani" | "menunggu_konfirmasi" | "selesai"
      user_role: "admin" | "sales"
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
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
    Enums: {
      agent_recruit_status: ["calon", "terverifikasi", "ditolak"],
      batch_status: ["terbuka", "selesai"],
      device_status: [
        "gudang",
        "dibawa",
        "terjual",
        "aktif",
        "retur_pelanggan",
        "rusak",
        "dikembalikan_mora",
      ],
      followup_channel: ["wa", "telepon", "kunjungan"],
      followup_result: ["respon", "tidak_respon", "sudah_bisa", "belum_bisa"],
      followup_status: ["terjadwal", "selesai"],
      followup_type: [
        "cek_instalasi",
        "sapa",
        "reminder_bayar",
        "konfirmasi_perbaikan",
        "tawar_perpanjangan",
      ],
      match_status: ["menunggu", "cocok", "beda"],
      movement_type: [
        "masuk",
        "keluar",
        "transfer",
        "retur",
        "terjual",
        "batal_jual",
        "aktif",
        "tarik",
        "cek_layak",
        "rusak",
        "pindah_pelanggan",
        "kembali_mora",
      ],
      ownership_type: ["sewa", "beli"],
      pickup_status: [
        "perlu_ditarik",
        "dijadwalkan",
        "ditarik",
        "batal",
        "gagal",
      ],
      recon_status: ["terbuka", "selesai"],
      recon_type: [
        "sn_asing",
        "belum_diinput",
        "sales_beda",
        "belum_di_laporan",
        "jenis_beda",
      ],
      request_status: ["menunggu", "diterima", "ditolak", "batal"],
      request_type: ["transfer", "retur"],
      sale_channel: ["act", "agen"],
      sale_status: ["aktif", "dibatalkan"],
      ticket_category: [
        "wifi_tidak_konek",
        "sinyal_lemah",
        "lambat",
        "modem_rusak",
        "lainnya",
      ],
      ticket_status: ["baru", "ditangani", "menunggu_konfirmasi", "selesai"],
      user_role: ["admin", "sales"],
    },
  },
} as const
