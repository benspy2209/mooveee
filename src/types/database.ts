export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      activities: {
        Row: {
          arrival_margin_min: number | null
          child_id: string
          created_at: string
          departure_delay_min: number | null
          distance_band: Database["public"]["Enums"]["distance_band"]
          ecart_max_min: number
          ends_at: string | null
          household_id: string
          hub_id: string | null
          id: string
          label: string
          lat: number | null
          lng: number | null
          location_label: string | null
          place_id: string | null
          rrule: string | null
          series_ends_on: string | null
          starts_at: string | null
          temps_en_plus_max_min: number
          travel_minutes: number | null
        }
        Insert: {
          arrival_margin_min?: number | null
          child_id: string
          created_at?: string
          departure_delay_min?: number | null
          distance_band?: Database["public"]["Enums"]["distance_band"]
          ecart_max_min?: number
          ends_at?: string | null
          household_id: string
          hub_id?: string | null
          id?: string
          label: string
          lat?: number | null
          lng?: number | null
          location_label?: string | null
          place_id?: string | null
          rrule?: string | null
          series_ends_on?: string | null
          starts_at?: string | null
          temps_en_plus_max_min?: number
          travel_minutes?: number | null
        }
        Update: {
          arrival_margin_min?: number | null
          child_id?: string
          created_at?: string
          departure_delay_min?: number | null
          distance_band?: Database["public"]["Enums"]["distance_band"]
          ecart_max_min?: number
          ends_at?: string | null
          household_id?: string
          hub_id?: string | null
          id?: string
          label?: string
          lat?: number | null
          lng?: number | null
          location_label?: string | null
          place_id?: string | null
          rrule?: string | null
          series_ends_on?: string | null
          starts_at?: string | null
          temps_en_plus_max_min?: number
          travel_minutes?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "activities_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      api_calls_monthly: {
        Row: {
          calls: number
          month: string
          service: string
        }
        Insert: {
          calls?: number
          month: string
          service: string
        }
        Update: {
          calls?: number
          month?: string
          service?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      child_authorized_adults: {
        Row: {
          can_drive: boolean
          can_receive: boolean
          can_request: boolean
          child_id: string
          created_at: string
          created_by: string
          id: string
          name: string
          relation: string | null
          revoked_at: string | null
        }
        Insert: {
          can_drive?: boolean
          can_receive?: boolean
          can_request?: boolean
          child_id: string
          created_at?: string
          created_by: string
          id?: string
          name: string
          relation?: string | null
          revoked_at?: string | null
        }
        Update: {
          can_drive?: boolean
          can_receive?: boolean
          can_request?: boolean
          child_id?: string
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          relation?: string | null
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "child_authorized_adults_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "child_authorized_adults_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      children: {
        Row: {
          birth_year: number | null
          booster_seat: boolean
          color: string | null
          created_at: string
          first_name: string
          household_id: string
          id: string
          photo_consent: boolean
          photo_url: string | null
          updated_at: string
        }
        Insert: {
          birth_year?: number | null
          booster_seat?: boolean
          color?: string | null
          created_at?: string
          first_name: string
          household_id: string
          id?: string
          photo_consent?: boolean
          photo_url?: string | null
          updated_at?: string
        }
        Update: {
          birth_year?: number | null
          booster_seat?: boolean
          color?: string | null
          created_at?: string
          first_name?: string
          household_id?: string
          id?: string
          photo_consent?: boolean
          photo_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "children_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      consents: {
        Row: {
          granted: boolean
          granted_at: string
          id: string
          policy_version: string
          revoked_at: string | null
          type: Database["public"]["Enums"]["consent_type"]
          user_id: string
        }
        Insert: {
          granted: boolean
          granted_at?: string
          id?: string
          policy_version: string
          revoked_at?: string | null
          type: Database["public"]["Enums"]["consent_type"]
          user_id: string
        }
        Update: {
          granted?: boolean
          granted_at?: string
          id?: string
          policy_version?: string
          revoked_at?: string | null
          type?: Database["public"]["Enums"]["consent_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "consents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      defraiement_records: {
        Row: {
          amount_eur: number
          created_at: string
          distance_km: number
          exported_at: string | null
          id: string
          performed_on: string
          trip_id: string
          volunteer_recognition_id: string
        }
        Insert: {
          amount_eur: number
          created_at?: string
          distance_km: number
          exported_at?: string | null
          id?: string
          performed_on: string
          trip_id: string
          volunteer_recognition_id: string
        }
        Update: {
          amount_eur?: number
          created_at?: string
          distance_km?: number
          exported_at?: string | null
          id?: string
          performed_on?: string
          trip_id?: string
          volunteer_recognition_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "defraiement_records_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "defraiement_records_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "defraiement_records_volunteer_recognition_id_fkey"
            columns: ["volunteer_recognition_id"]
            isOneToOne: false
            referencedRelation: "volunteer_recognitions"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_profiles: {
        Row: {
          car_color: string | null
          car_model: string | null
          photo_path: string | null
          plate: string | null
          share_plate: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          car_color?: string | null
          car_model?: string | null
          photo_path?: string | null
          plate?: string | null
          share_plate?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          car_color?: string | null
          car_model?: string | null
          photo_path?: string | null
          plate?: string | null
          share_plate?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      family_blocks: {
        Row: {
          blocked_household: string
          blocker_household: string
          created_at: string
          created_by: string
          id: string
        }
        Insert: {
          blocked_household: string
          blocker_household: string
          created_at?: string
          created_by: string
          id?: string
        }
        Update: {
          blocked_household?: string
          blocker_household?: string
          created_at?: string
          created_by?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_blocks_blocked_household_fkey"
            columns: ["blocked_household"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_blocks_blocker_household_fkey"
            columns: ["blocker_household"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_blocks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      family_links: {
        Row: {
          accepted_at: string | null
          created_at: string
          household_a: string
          household_b: string
          id: string
          proposed_by: string
          status: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string
          household_a: string
          household_b: string
          id?: string
          proposed_by: string
          status?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          household_a?: string
          household_b?: string
          id?: string
          proposed_by?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_links_household_a_fkey"
            columns: ["household_a"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_links_household_b_fkey"
            columns: ["household_b"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_links_proposed_by_fkey"
            columns: ["proposed_by"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      household_invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          expires_at: string
          household_id: string
          id: string
          invited_by: string
          role: Database["public"]["Enums"]["household_role"]
          status: string
          token: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          expires_at?: string
          household_id: string
          id?: string
          invited_by: string
          role?: Database["public"]["Enums"]["household_role"]
          status?: string
          token?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          household_id?: string
          id?: string
          invited_by?: string
          role?: Database["public"]["Enums"]["household_role"]
          status?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_invitations_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "household_invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      household_members: {
        Row: {
          household_id: string
          id: string
          is_admin: boolean
          joined_at: string
          role: Database["public"]["Enums"]["household_role"]
          user_id: string
        }
        Insert: {
          household_id: string
          id?: string
          is_admin?: boolean
          joined_at?: string
          role: Database["public"]["Enums"]["household_role"]
          user_id: string
        }
        Update: {
          household_id?: string
          id?: string
          is_admin?: boolean
          joined_at?: string
          role?: Database["public"]["Enums"]["household_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_members_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "household_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      household_passwords: {
        Row: {
          household_id: string
          updated_at: string
          updated_by: string | null
          word: string
        }
        Insert: {
          household_id: string
          updated_at?: string
          updated_by?: string | null
          word: string
        }
        Update: {
          household_id?: string
          updated_at?: string
          updated_by?: string | null
          word?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_passwords_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: true
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "household_passwords_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      household_places: {
        Row: {
          created_at: string
          custom_label: string | null
          household_id: string
          id: string
          place_id: string
        }
        Insert: {
          created_at?: string
          custom_label?: string | null
          household_id: string
          id?: string
          place_id: string
        }
        Update: {
          created_at?: string
          custom_label?: string | null
          household_id?: string
          id?: string
          place_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_places_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "household_places_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      household_trip_pauses: {
        Row: {
          created_at: string
          created_by: string
          ends_on: string
          household_id: string
          id: string
          starts_on: string
        }
        Insert: {
          created_at?: string
          created_by: string
          ends_on: string
          household_id: string
          id?: string
          starts_on: string
        }
        Update: {
          created_at?: string
          created_by?: string
          ends_on?: string
          household_id?: string
          id?: string
          starts_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_trip_pauses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "household_trip_pauses_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      household_week_responses: {
        Row: {
          household_id: string
          responded_at: string
          user_id: string
          week_start: string
        }
        Insert: {
          household_id: string
          responded_at?: string
          user_id: string
          week_start: string
        }
        Update: {
          household_id?: string
          responded_at?: string
          user_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_week_responses_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "household_week_responses_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      households: {
        Row: {
          calendrier_scolaire: string
          created_at: string
          created_by: string
          id: string
          name: string
          rappel_heure: number
          recap_heure: number
          recap_jour: number
          updated_at: string
          usual_place_id: string | null
        }
        Insert: {
          calendrier_scolaire?: string
          created_at?: string
          created_by: string
          id?: string
          name: string
          rappel_heure?: number
          recap_heure?: number
          recap_jour?: number
          updated_at?: string
          usual_place_id?: string | null
        }
        Update: {
          calendrier_scolaire?: string
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          rappel_heure?: number
          recap_heure?: number
          recap_jour?: number
          updated_at?: string
          usual_place_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "households_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "households_usual_place_id_fkey"
            columns: ["usual_place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_bridges: {
        Row: {
          approved_at: string | null
          bridge_type: string
          created_at: string
          id: string
          is_active: boolean
          source_hub_id: string
          target_hub_id: string
        }
        Insert: {
          approved_at?: string | null
          bridge_type: string
          created_at?: string
          id?: string
          is_active?: boolean
          source_hub_id: string
          target_hub_id: string
        }
        Update: {
          approved_at?: string | null
          bridge_type?: string
          created_at?: string
          id?: string
          is_active?: boolean
          source_hub_id?: string
          target_hub_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_bridges_source_hub_id_fkey"
            columns: ["source_hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_bridges_target_hub_id_fkey"
            columns: ["target_hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_member_suspensions: {
        Row: {
          hub_id: string
          suspended_at: string
          suspended_by: string | null
          user_id: string
        }
        Insert: {
          hub_id: string
          suspended_at?: string
          suspended_by?: string | null
          user_id: string
        }
        Update: {
          hub_id?: string
          suspended_at?: string
          suspended_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_member_suspensions_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_member_suspensions_suspended_by_fkey"
            columns: ["suspended_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_member_suspensions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_members: {
        Row: {
          household_id: string
          hub_id: string
          id: string
          invited_by: string | null
          invited_via: string | null
          is_admin: boolean
          joined_at: string
          user_id: string
          validated_at: string | null
        }
        Insert: {
          household_id: string
          hub_id: string
          id?: string
          invited_by?: string | null
          invited_via?: string | null
          is_admin?: boolean
          joined_at?: string
          user_id: string
          validated_at?: string | null
        }
        Update: {
          household_id?: string
          hub_id?: string
          id?: string
          invited_by?: string | null
          invited_via?: string | null
          is_admin?: boolean
          joined_at?: string
          user_id?: string
          validated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hub_members_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_members_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_members_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_membership_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          hub_id: string
          id: string
          user_id: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          hub_id: string
          id?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          hub_id?: string
          id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hub_membership_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_membership_log_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_membership_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_pact_acceptances: {
        Row: {
          accepted_at: string
          hub_id: string
          id: string
          pact_version: string
          user_id: string
        }
        Insert: {
          accepted_at?: string
          hub_id: string
          id?: string
          pact_version: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          hub_id?: string
          id?: string
          pact_version?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_pact_acceptances_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_pact_acceptances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_relations: {
        Row: {
          activation_status: string
          created_at: string
          hub_a_id: string
          hub_b_id: string
          id: string
          relation_type: string
        }
        Insert: {
          activation_status?: string
          created_at?: string
          hub_a_id: string
          hub_b_id: string
          id?: string
          relation_type: string
        }
        Update: {
          activation_status?: string
          created_at?: string
          hub_a_id?: string
          hub_b_id?: string
          id?: string
          relation_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_relations_hub_a_id_fkey"
            columns: ["hub_a_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_relations_hub_b_id_fkey"
            columns: ["hub_b_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
        ]
      }
      hubs: {
        Row: {
          activated_at: string | null
          certified_at: string | null
          created_at: string
          id: string
          institution_id: string | null
          join_code: string
          kind: Database["public"]["Enums"]["hub_kind"]
          municipality: string
          name: string
          owner_id: string
          place_label: string
          place_lat: number | null
          place_lng: number | null
          status: Database["public"]["Enums"]["hub_status"]
        }
        Insert: {
          activated_at?: string | null
          certified_at?: string | null
          created_at?: string
          id?: string
          institution_id?: string | null
          join_code: string
          kind: Database["public"]["Enums"]["hub_kind"]
          municipality: string
          name: string
          owner_id: string
          place_label: string
          place_lat?: number | null
          place_lng?: number | null
          status?: Database["public"]["Enums"]["hub_status"]
        }
        Update: {
          activated_at?: string | null
          certified_at?: string | null
          created_at?: string
          id?: string
          institution_id?: string | null
          join_code?: string
          kind?: Database["public"]["Enums"]["hub_kind"]
          municipality?: string
          name?: string
          owner_id?: string
          place_label?: string
          place_lat?: number | null
          place_lng?: number | null
          status?: Database["public"]["Enums"]["hub_status"]
        }
        Relationships: [
          {
            foreignKeyName: "hubs_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hubs_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      impact_snapshots: {
        Row: {
          co2_saved_kg: number | null
          computed_at: string
          families_count: number
          hub_id: string | null
          id: string
          km_saved: number | null
          municipality: string | null
          period_month: string
          trips_shared: number
        }
        Insert: {
          co2_saved_kg?: number | null
          computed_at?: string
          families_count: number
          hub_id?: string | null
          id?: string
          km_saved?: number | null
          municipality?: string | null
          period_month: string
          trips_shared: number
        }
        Update: {
          co2_saved_kg?: number | null
          computed_at?: string
          families_count?: number
          hub_id?: string | null
          id?: string
          km_saved?: number | null
          municipality?: string | null
          period_month?: string
          trips_shared?: number
        }
        Relationships: [
          {
            foreignKeyName: "impact_snapshots_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
        ]
      }
      institution_usage_metrics: {
        Row: {
          active_families: number
          computed_at: string
          features_enabled: Json
          hubs_count: number
          id: string
          institution_id: string
          period_month: string
          trips_volume: number
        }
        Insert: {
          active_families?: number
          computed_at?: string
          features_enabled?: Json
          hubs_count?: number
          id?: string
          institution_id: string
          period_month: string
          trips_volume?: number
        }
        Update: {
          active_families?: number
          computed_at?: string
          features_enabled?: Json
          hubs_count?: number
          id?: string
          institution_id?: string
          period_month?: string
          trips_volume?: number
        }
        Relationships: [
          {
            foreignKeyName: "institution_usage_metrics_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
        ]
      }
      institutional_messages: {
        Row: {
          author_id: string
          body: string
          hub_id: string
          id: string
          institution_id: string
          published_at: string
          title: string
        }
        Insert: {
          author_id: string
          body: string
          hub_id: string
          id?: string
          institution_id: string
          published_at?: string
          title: string
        }
        Update: {
          author_id?: string
          body?: string
          hub_id?: string
          id?: string
          institution_id?: string
          published_at?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "institutional_messages_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "institutional_messages_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "institutional_messages_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
        ]
      }
      institutions: {
        Row: {
          contact_email: string | null
          created_at: string
          id: string
          kind: string
          name: string
          tier: string | null
          vat_number: string | null
        }
        Insert: {
          contact_email?: string | null
          created_at?: string
          id?: string
          kind: string
          name: string
          tier?: string | null
          vat_number?: string | null
        }
        Update: {
          contact_email?: string | null
          created_at?: string
          id?: string
          kind?: string
          name?: string
          tier?: string | null
          vat_number?: string | null
        }
        Relationships: []
      }
      meeting_point_choices: {
        Row: {
          created_at: string
          household_id: string
          meeting_point_id: string
        }
        Insert: {
          created_at?: string
          household_id: string
          meeting_point_id: string
        }
        Update: {
          created_at?: string
          household_id?: string
          meeting_point_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_point_choices_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_point_choices_meeting_point_id_fkey"
            columns: ["meeting_point_id"]
            isOneToOne: false
            referencedRelation: "meeting_points"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_points: {
        Row: {
          created_at: string
          description: string | null
          hub_id: string
          id: string
          is_default: boolean
          label: string
          lat: number | null
          lng: number | null
          photo_url: string | null
          place_id: string | null
          proposed_by: string | null
          proposed_household: string | null
          statut: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          hub_id: string
          id?: string
          is_default?: boolean
          label: string
          lat?: number | null
          lng?: number | null
          photo_url?: string | null
          place_id?: string | null
          proposed_by?: string | null
          proposed_household?: string | null
          statut?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          hub_id?: string
          id?: string
          is_default?: boolean
          label?: string
          lat?: number | null
          lng?: number | null
          photo_url?: string | null
          place_id?: string | null
          proposed_by?: string | null
          proposed_household?: string | null
          statut?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_points_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_points_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_points_proposed_by_fkey"
            columns: ["proposed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_points_proposed_household_fkey"
            columns: ["proposed_household"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          author_id: string
          body: string
          channel: Database["public"]["Enums"]["channel_type"]
          created_at: string
          household_id: string | null
          hub_id: string | null
          id: string
          trip_id: string | null
          trip_request_id: string | null
        }
        Insert: {
          author_id: string
          body: string
          channel: Database["public"]["Enums"]["channel_type"]
          created_at?: string
          household_id?: string | null
          hub_id?: string | null
          id?: string
          trip_id?: string | null
          trip_request_id?: string | null
        }
        Update: {
          author_id?: string
          body?: string
          channel?: Database["public"]["Enums"]["channel_type"]
          created_at?: string
          household_id?: string | null
          hub_id?: string | null
          id?: string
          trip_id?: string | null
          trip_request_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_trip_request_id_fkey"
            columns: ["trip_request_id"]
            isOneToOne: false
            referencedRelation: "trip_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      mooves_balance: {
        Row: {
          balance: number
          updated_at: string
          user_id: string
        }
        Insert: {
          balance?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mooves_balance_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      mooves_ledger: {
        Row: {
          amount: number
          created_at: string
          grant_id: string | null
          id: string
          movement: Database["public"]["Enums"]["moove_movement"]
          reason: string | null
          trip_id: string | null
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          grant_id?: string | null
          id?: string
          movement: Database["public"]["Enums"]["moove_movement"]
          reason?: string | null
          trip_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          grant_id?: string | null
          id?: string
          movement?: Database["public"]["Enums"]["moove_movement"]
          reason?: string | null
          trip_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mooves_ledger_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mooves_ledger_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mooves_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      mooves_trip_credits: {
        Row: {
          child_id: string
          credited_at: string
          trip_id: string
        }
        Insert: {
          child_id: string
          credited_at?: string
          trip_id: string
        }
        Update: {
          child_id?: string
          credited_at?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mooves_trip_credits_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mooves_trip_credits_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mooves_trip_credits_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      need_dismissals: {
        Row: {
          created_at: string
          need_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          need_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          need_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "need_dismissals_need_id_fkey"
            columns: ["need_id"]
            isOneToOne: false
            referencedRelation: "trip_needs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "need_dismissals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      need_messages: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          offer_id: string
        }
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          offer_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          offer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "need_messages_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "need_messages_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "trip_need_offers"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          channel: string | null
          max_per_day: number | null
          max_per_week: number | null
          quiet_hours_end: string | null
          quiet_hours_start: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          channel?: string | null
          max_per_day?: number | null
          max_per_week?: number | null
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          channel?: string | null
          max_per_day?: number | null
          max_per_week?: number | null
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          dedup_key: string
          email_sent_at: string | null
          email_status: string
          hub_id: string | null
          id: string
          kind: string
          push_sent_at: string | null
          request_id: string | null
          seen_at: string | null
          title: string
          trip_id: string | null
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          dedup_key: string
          email_sent_at?: string | null
          email_status?: string
          hub_id?: string | null
          id?: string
          kind: string
          push_sent_at?: string | null
          request_id?: string | null
          seen_at?: string | null
          title: string
          trip_id?: string | null
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          dedup_key?: string
          email_sent_at?: string | null
          email_status?: string
          hub_id?: string | null
          id?: string
          kind?: string
          push_sent_at?: string | null
          request_id?: string | null
          seen_at?: string | null
          title?: string
          trip_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "trip_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunity_matches: {
        Row: {
          detected_at: string
          driver_user_id: string
          hub_id: string | null
          id: string
          request_trip_id: string
          status: string
          trip_id: string
          updated_at: string | null
          via_hub_relation_id: string | null
        }
        Insert: {
          detected_at?: string
          driver_user_id: string
          hub_id?: string | null
          id?: string
          request_trip_id: string
          status?: string
          trip_id: string
          updated_at?: string | null
          via_hub_relation_id?: string | null
        }
        Update: {
          detected_at?: string
          driver_user_id?: string
          hub_id?: string | null
          id?: string
          request_trip_id?: string
          status?: string
          trip_id?: string
          updated_at?: string | null
          via_hub_relation_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "opportunity_matches_driver_user_id_fkey"
            columns: ["driver_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_matches_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_matches_request_trip_id_fkey"
            columns: ["request_trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_matches_request_trip_id_fkey"
            columns: ["request_trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_matches_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_matches_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_matches_via_hub_relation_id_fkey"
            columns: ["via_hub_relation_id"]
            isOneToOne: false
            referencedRelation: "hub_relations"
            referencedColumns: ["id"]
          },
        ]
      }
      places: {
        Row: {
          added_by_household: string | null
          address: string | null
          aliases: string[]
          coords_at: string | null
          coords_source: string | null
          created_at: string
          created_by: string | null
          external_place_id: string | null
          id: string
          label: string
          lat: number | null
          lng: number | null
          municipality: string | null
          place_type: string | null
          postal_code: string | null
          visibility: string
          website: string | null
          website_validated_at: string | null
        }
        Insert: {
          added_by_household?: string | null
          address?: string | null
          aliases?: string[]
          coords_at?: string | null
          coords_source?: string | null
          created_at?: string
          created_by?: string | null
          external_place_id?: string | null
          id?: string
          label: string
          lat?: number | null
          lng?: number | null
          municipality?: string | null
          place_type?: string | null
          postal_code?: string | null
          visibility?: string
          website?: string | null
          website_validated_at?: string | null
        }
        Update: {
          added_by_household?: string | null
          address?: string | null
          aliases?: string[]
          coords_at?: string | null
          coords_source?: string | null
          created_at?: string
          created_by?: string | null
          external_place_id?: string | null
          id?: string
          label?: string
          lat?: number | null
          lng?: number | null
          municipality?: string | null
          place_type?: string | null
          postal_code?: string | null
          visibility?: string
          website?: string | null
          website_validated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "places_added_by_household_fkey"
            columns: ["added_by_household"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "places_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_success_at: string | null
          p256dh: string
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_success_at?: string | null
          p256dh: string
          user_id?: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_success_at?: string | null
          p256dh?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      regular_trips: {
        Row: {
          created_at: string
          depart_time: string
          from_place_id: string | null
          household_id: string
          id: string
          label: string
          only_week_of: string | null
          seats: number
          to_place_id: string | null
          to_zone: string | null
          updated_at: string
          user_id: string | null
          weekdays: number[]
        }
        Insert: {
          created_at?: string
          depart_time: string
          from_place_id?: string | null
          household_id: string
          id?: string
          label: string
          only_week_of?: string | null
          seats?: number
          to_place_id?: string | null
          to_zone?: string | null
          updated_at?: string
          user_id?: string | null
          weekdays: number[]
        }
        Update: {
          created_at?: string
          depart_time?: string
          from_place_id?: string | null
          household_id?: string
          id?: string
          label?: string
          only_week_of?: string | null
          seats?: number
          to_place_id?: string | null
          to_zone?: string | null
          updated_at?: string
          user_id?: string | null
          weekdays?: number[]
        }
        Relationships: [
          {
            foreignKeyName: "regular_trips_from_place_id_fkey"
            columns: ["from_place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regular_trips_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regular_trips_to_place_id_fkey"
            columns: ["to_place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regular_trips_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          body: string
          category: string
          created_at: string
          hub_id: string | null
          id: string
          involves_minor: boolean
          reporter_id: string
          status: Database["public"]["Enums"]["report_status"]
          target_user_id: string | null
          trip_id: string | null
        }
        Insert: {
          body: string
          category: string
          created_at?: string
          hub_id?: string | null
          id?: string
          involves_minor?: boolean
          reporter_id: string
          status?: Database["public"]["Enums"]["report_status"]
          target_user_id?: string | null
          trip_id?: string | null
        }
        Update: {
          body?: string
          category?: string
          created_at?: string
          hub_id?: string | null
          id?: string
          involves_minor?: boolean
          reporter_id?: string
          status?: Database["public"]["Enums"]["report_status"]
          target_user_id?: string | null
          trip_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      rotation_agreements: {
        Row: {
          created_at: string
          created_by: string | null
          direction: Database["public"]["Enums"]["trip_direction"]
          ends_on: string
          hub_id: string
          id: string
          include_weekend: boolean
          kind: string
          label: string
          pattern: string
          split: string
          starts_on: string
          status: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          direction: Database["public"]["Enums"]["trip_direction"]
          ends_on: string
          hub_id: string
          id?: string
          include_weekend?: boolean
          kind?: string
          label: string
          pattern: string
          split?: string
          starts_on: string
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          direction?: Database["public"]["Enums"]["trip_direction"]
          ends_on?: string
          hub_id?: string
          id?: string
          include_weekend?: boolean
          kind?: string
          label?: string
          pattern?: string
          split?: string
          starts_on?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "rotation_agreements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_agreements_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
        ]
      }
      rotation_members: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          activity_id: string | null
          agreement_id: string
          household_id: string
          position: number
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          activity_id?: string | null
          agreement_id: string
          household_id: string
          position: number
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          activity_id?: string | null
          agreement_id?: string
          household_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "rotation_members_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_members_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_members_agreement_id_fkey"
            columns: ["agreement_id"]
            isOneToOne: false
            referencedRelation: "rotation_agreements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_members_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      rotation_occurrences: {
        Row: {
          agreement_id: string
          direction: Database["public"]["Enums"]["trip_direction"]
          driver_household_id: string | null
          driver_trip_id: string | null
          on_date: string
          planned_household_id: string | null
          state: string
        }
        Insert: {
          agreement_id: string
          direction: Database["public"]["Enums"]["trip_direction"]
          driver_household_id?: string | null
          driver_trip_id?: string | null
          on_date: string
          planned_household_id?: string | null
          state?: string
        }
        Update: {
          agreement_id?: string
          direction?: Database["public"]["Enums"]["trip_direction"]
          driver_household_id?: string | null
          driver_trip_id?: string | null
          on_date?: string
          planned_household_id?: string | null
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "rotation_occurrences_agreement_id_fkey"
            columns: ["agreement_id"]
            isOneToOne: false
            referencedRelation: "rotation_agreements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_occurrences_driver_household_id_fkey"
            columns: ["driver_household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_occurrences_driver_trip_id_fkey"
            columns: ["driver_trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_occurrences_driver_trip_id_fkey"
            columns: ["driver_trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_occurrences_planned_household_id_fkey"
            columns: ["planned_household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      rotation_slots: {
        Row: {
          agreement_id: string
          driver_household_id: string
          weekday: number
        }
        Insert: {
          agreement_id: string
          driver_household_id: string
          weekday: number
        }
        Update: {
          agreement_id?: string
          driver_household_id?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "rotation_slots_agreement_id_fkey"
            columns: ["agreement_id"]
            isOneToOne: false
            referencedRelation: "rotation_agreements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_slots_driver_household_id_fkey"
            columns: ["driver_household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      share_link_events: {
        Row: {
          created_at: string
          id: string
          kind: string
          link_id: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          kind: string
          link_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          link_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "share_link_events_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "share_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_link_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      share_links: {
        Row: {
          channel: string | null
          created_at: string
          created_by: string
          expires_at: string
          hub_id: string
          id: string
          token: string
          trip_id: string | null
        }
        Insert: {
          channel?: string | null
          created_at?: string
          created_by: string
          expires_at: string
          hub_id: string
          id?: string
          token?: string
          trip_id?: string | null
        }
        Update: {
          channel?: string | null
          created_at?: string
          created_by?: string
          expires_at?: string
          hub_id?: string
          id?: string
          token?: string
          trip_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "share_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_links_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_links_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_links_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      solidarity_fund_grants: {
        Row: {
          amount: number
          beneficiary_id: string
          created_at: string
          granted_by: string | null
          id: string
          institution_id: string | null
          reason: string | null
          sponsor_label: string | null
        }
        Insert: {
          amount: number
          beneficiary_id: string
          created_at?: string
          granted_by?: string | null
          id?: string
          institution_id?: string | null
          reason?: string | null
          sponsor_label?: string | null
        }
        Update: {
          amount?: number
          beneficiary_id?: string
          created_at?: string
          granted_by?: string | null
          id?: string
          institution_id?: string | null
          reason?: string | null
          sponsor_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "solidarity_fund_grants_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solidarity_fund_grants_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solidarity_fund_grants_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_children: {
        Row: {
          child_id: string
          trip_id: string
        }
        Insert: {
          child_id: string
          trip_id: string
        }
        Update: {
          child_id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_children_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_children_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_children_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_dropoff_confirmations: {
        Row: {
          child_id: string
          confirmed_at: string
          confirmed_by: string
          id: string
          trip_id: string
        }
        Insert: {
          child_id: string
          confirmed_at?: string
          confirmed_by: string
          id?: string
          trip_id: string
        }
        Update: {
          child_id?: string
          confirmed_at?: string
          confirmed_by?: string
          id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_dropoff_confirmations_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_dropoff_confirmations_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_dropoff_confirmations_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_dropoff_confirmations_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_events: {
        Row: {
          actor_id: string
          child_id: string | null
          corrects: string | null
          created_at: string
          eta: string | null
          id: string
          kind: string
          note: string | null
          occurred_at: string
          trip_id: string
        }
        Insert: {
          actor_id: string
          child_id?: string | null
          corrects?: string | null
          created_at?: string
          eta?: string | null
          id?: string
          kind: string
          note?: string | null
          occurred_at?: string
          trip_id: string
        }
        Update: {
          actor_id?: string
          child_id?: string | null
          corrects?: string | null
          created_at?: string
          eta?: string | null
          id?: string
          kind?: string
          note?: string | null
          occurred_at?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_events_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_events_corrects_fkey"
            columns: ["corrects"]
            isOneToOne: false
            referencedRelation: "trip_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_events_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_events_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_follows: {
        Row: {
          created_at: string
          trip_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          trip_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          trip_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_follows_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_follows_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_follows_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_household_asks: {
        Row: {
          asked_at: string
          asked_by: string | null
          closed_at: string | null
          deadline: string
          expired_at: string | null
          household_id: string
          reminded_at: string | null
          stage: string
          trip_id: string
        }
        Insert: {
          asked_at?: string
          asked_by?: string | null
          closed_at?: string | null
          deadline: string
          expired_at?: string | null
          household_id: string
          reminded_at?: string | null
          stage?: string
          trip_id: string
        }
        Update: {
          asked_at?: string
          asked_by?: string | null
          closed_at?: string | null
          deadline?: string
          expired_at?: string | null
          household_id?: string
          reminded_at?: string | null
          stage?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_household_asks_asked_by_fkey"
            columns: ["asked_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_household_asks_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_household_asks_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: true
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_household_asks_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: true
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_need_offers: {
        Row: {
          created_at: string
          driver_household_id: string
          driver_id: string
          id: string
          need_id: string
          responded_at: string | null
          status: string
        }
        Insert: {
          created_at?: string
          driver_household_id: string
          driver_id: string
          id?: string
          need_id: string
          responded_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          driver_household_id?: string
          driver_id?: string
          id?: string
          need_id?: string
          responded_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_need_offers_driver_household_id_fkey"
            columns: ["driver_household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_need_offers_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_need_offers_need_id_fkey"
            columns: ["need_id"]
            isOneToOne: false
            referencedRelation: "trip_needs"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_needs: {
        Row: {
          accepted_offer_id: string | null
          closed_at: string | null
          created_at: string
          driver_trip_id: string | null
          handover_code: string | null
          household_id: string
          id: string
          meeting_place_id: string | null
          meeting_point_id: string | null
          relance_at: string | null
          requested_by: string | null
          status: string
          trip_id: string
        }
        Insert: {
          accepted_offer_id?: string | null
          closed_at?: string | null
          created_at?: string
          driver_trip_id?: string | null
          handover_code?: string | null
          household_id: string
          id?: string
          meeting_place_id?: string | null
          meeting_point_id?: string | null
          relance_at?: string | null
          requested_by?: string | null
          status?: string
          trip_id: string
        }
        Update: {
          accepted_offer_id?: string | null
          closed_at?: string | null
          created_at?: string
          driver_trip_id?: string | null
          handover_code?: string | null
          household_id?: string
          id?: string
          meeting_place_id?: string | null
          meeting_point_id?: string | null
          relance_at?: string | null
          requested_by?: string | null
          status?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_needs_driver_trip_id_fkey"
            columns: ["driver_trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_needs_driver_trip_id_fkey"
            columns: ["driver_trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_needs_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_needs_meeting_place_id_fkey"
            columns: ["meeting_place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_needs_meeting_point_id_fkey"
            columns: ["meeting_point_id"]
            isOneToOne: false
            referencedRelation: "meeting_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_needs_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_needs_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: true
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_needs_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: true
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_offers: {
        Row: {
          boosters: number
          created_at: string
          created_by: string
          emergency: string
          pickup_at: string
          pickup_label: string
          trip_id: string
        }
        Insert: {
          boosters?: number
          created_at?: string
          created_by: string
          emergency: string
          pickup_at: string
          pickup_label: string
          trip_id: string
        }
        Update: {
          boosters?: number
          created_at?: string
          created_by?: string
          emergency?: string
          pickup_at?: string
          pickup_label?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_offers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_offers_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: true
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_offers_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: true
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_private_notes: {
        Row: {
          household_id: string
          note: string
          trip_id: string
          updated_at: string
        }
        Insert: {
          household_id: string
          note: string
          trip_id: string
          updated_at?: string
        }
        Update: {
          household_id?: string
          note?: string
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_private_notes_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_private_notes_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: true
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_private_notes_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: true
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_request_approvals: {
        Row: {
          approved_at: string
          approved_by: string
          household_id: string
          proposal_id: string
        }
        Insert: {
          approved_at?: string
          approved_by: string
          household_id: string
          proposal_id: string
        }
        Update: {
          approved_at?: string
          approved_by?: string
          household_id?: string
          proposal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_request_approvals_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_request_approvals_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_request_approvals_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "trip_request_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_request_proposals: {
        Row: {
          author_id: string
          booster: string
          created_at: string
          dropoff_label: string
          dropoff_mode: string | null
          emergency: string
          id: string
          note: string | null
          pickup_at: string
          pickup_label: string
          receiver_name: string
          rejected_at: string | null
          rejected_by: string | null
          relay_adult: string | null
          relay_at: string | null
          relay_label: string | null
          request_id: string
          version: number
        }
        Insert: {
          author_id: string
          booster: string
          created_at?: string
          dropoff_label: string
          dropoff_mode?: string | null
          emergency: string
          id?: string
          note?: string | null
          pickup_at: string
          pickup_label: string
          receiver_name: string
          rejected_at?: string | null
          rejected_by?: string | null
          relay_adult?: string | null
          relay_at?: string | null
          relay_label?: string | null
          request_id: string
          version: number
        }
        Update: {
          author_id?: string
          booster?: string
          created_at?: string
          dropoff_label?: string
          dropoff_mode?: string | null
          emergency?: string
          id?: string
          note?: string | null
          pickup_at?: string
          pickup_label?: string
          receiver_name?: string
          rejected_at?: string | null
          rejected_by?: string | null
          relay_adult?: string | null
          relay_at?: string | null
          relay_label?: string | null
          request_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "trip_request_proposals_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_request_proposals_rejected_by_fkey"
            columns: ["rejected_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_request_proposals_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "trip_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_requests: {
        Row: {
          child_id: string
          created_at: string
          expires_at: string | null
          id: string
          message: string | null
          requester_household_id: string
          requester_id: string
          responded_at: string | null
          rotation_agreement_id: string | null
          status: Database["public"]["Enums"]["trip_request_status"]
          trip_id: string
        }
        Insert: {
          child_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          message?: string | null
          requester_household_id: string
          requester_id: string
          responded_at?: string | null
          rotation_agreement_id?: string | null
          status?: Database["public"]["Enums"]["trip_request_status"]
          trip_id: string
        }
        Update: {
          child_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          message?: string | null
          requester_household_id?: string
          requester_id?: string
          responded_at?: string | null
          rotation_agreement_id?: string | null
          status?: Database["public"]["Enums"]["trip_request_status"]
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_requests_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_requests_requester_household_id_fkey"
            columns: ["requester_household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_requests_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_requests_rotation_agreement_id_fkey"
            columns: ["rotation_agreement_id"]
            isOneToOne: false
            referencedRelation: "rotation_agreements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_requests_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_requests_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_thanks: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          from_household: string
          id: string
          trip_id: string
        }
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          from_household: string
          id?: string
          trip_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          from_household?: string
          id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_thanks_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_thanks_from_household_fkey"
            columns: ["from_household"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_thanks_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_thanks_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_withdrawals: {
        Row: {
          closed_at: string | null
          created_at: string
          driver_id: string | null
          escalated_at: string | null
          id: string
          reason: string | null
          stage: string
          trip_id: string
        }
        Insert: {
          closed_at?: string | null
          created_at?: string
          driver_id?: string | null
          escalated_at?: string | null
          id?: string
          reason?: string | null
          stage?: string
          trip_id: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          driver_id?: string | null
          escalated_at?: string | null
          id?: string
          reason?: string | null
          stage?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_withdrawals_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_withdrawals_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_withdrawals_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trips: {
        Row: {
          activity_id: string | null
          covered_by_trip_id: string | null
          created_at: string
          departure_zone: string | null
          destination_label: string | null
          destination_lat: number | null
          destination_lng: number | null
          destination_place_id: string | null
          direction: Database["public"]["Enums"]["trip_direction"]
          distance_band: Database["public"]["Enums"]["distance_band"] | null
          distance_km: number | null
          driver_id: string | null
          has_children: boolean
          household_id: string
          hub_id: string | null
          id: string
          linked_trip_id: string | null
          meeting_point_id: string | null
          moved_from: string | null
          origin_label: string | null
          origin_lat: number | null
          origin_lng: number | null
          origin_place_id: string | null
          published_to_hub: boolean
          scheduled_at: string
          seats_available: number | null
          seats_total: number | null
          status: Database["public"]["Enums"]["trip_status"]
          updated_at: string
        }
        Insert: {
          activity_id?: string | null
          covered_by_trip_id?: string | null
          created_at?: string
          departure_zone?: string | null
          destination_label?: string | null
          destination_lat?: number | null
          destination_lng?: number | null
          destination_place_id?: string | null
          direction: Database["public"]["Enums"]["trip_direction"]
          distance_band?: Database["public"]["Enums"]["distance_band"] | null
          distance_km?: number | null
          driver_id?: string | null
          has_children?: boolean
          household_id: string
          hub_id?: string | null
          id?: string
          linked_trip_id?: string | null
          meeting_point_id?: string | null
          moved_from?: string | null
          origin_label?: string | null
          origin_lat?: number | null
          origin_lng?: number | null
          origin_place_id?: string | null
          published_to_hub?: boolean
          scheduled_at: string
          seats_available?: number | null
          seats_total?: number | null
          status?: Database["public"]["Enums"]["trip_status"]
          updated_at?: string
        }
        Update: {
          activity_id?: string | null
          covered_by_trip_id?: string | null
          created_at?: string
          departure_zone?: string | null
          destination_label?: string | null
          destination_lat?: number | null
          destination_lng?: number | null
          destination_place_id?: string | null
          direction?: Database["public"]["Enums"]["trip_direction"]
          distance_band?: Database["public"]["Enums"]["distance_band"] | null
          distance_km?: number | null
          driver_id?: string | null
          has_children?: boolean
          household_id?: string
          hub_id?: string | null
          id?: string
          linked_trip_id?: string | null
          meeting_point_id?: string | null
          moved_from?: string | null
          origin_label?: string | null
          origin_lat?: number | null
          origin_lng?: number | null
          origin_place_id?: string | null
          published_to_hub?: boolean
          scheduled_at?: string
          seats_available?: number | null
          seats_total?: number | null
          status?: Database["public"]["Enums"]["trip_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trips_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_covered_by_trip_id_fkey"
            columns: ["covered_by_trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_covered_by_trip_id_fkey"
            columns: ["covered_by_trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_destination_place_id_fkey"
            columns: ["destination_place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_linked_trip_id_fkey"
            columns: ["linked_trip_id"]
            isOneToOne: false
            referencedRelation: "hub_trips_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_linked_trip_id_fkey"
            columns: ["linked_trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_meeting_point_id_fkey"
            columns: ["meeting_point_id"]
            isOneToOne: false
            referencedRelation: "meeting_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_origin_place_id_fkey"
            columns: ["origin_place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      user_prompts: {
        Row: {
          invite_last_at: string | null
          invite_never: boolean
          suggestion_frequency: string
          suggestion_last_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          invite_last_at?: string | null
          invite_never?: boolean
          suggestion_frequency?: string
          suggestion_last_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          invite_last_at?: string | null
          invite_never?: boolean
          suggestion_frequency?: string
          suggestion_last_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_prompts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_suspensions: {
        Row: {
          created_at: string
          date_from: string
          date_to: string
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          date_from: string
          date_to: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          date_from?: string
          date_to?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_suspensions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          alertes_email: boolean
          avatar_url: string | null
          created_at: string
          detour_max_min: number
          first_name: string
          id: string
          last_name: string | null
          locale: string
          niveau_notifications: string
          phone: string | null
          postal_code: string | null
          proximite_rayon_km: number
          proximite_refus: boolean
          testeur_vocal_at: string | null
          updated_at: string
          zone_commune: string | null
          zone_consent_at: string | null
          zone_lat: number | null
          zone_lng: number | null
          zone_rayon_km: number | null
          zone_type: string | null
        }
        Insert: {
          alertes_email?: boolean
          avatar_url?: string | null
          created_at?: string
          detour_max_min?: number
          first_name: string
          id: string
          last_name?: string | null
          locale?: string
          niveau_notifications?: string
          phone?: string | null
          postal_code?: string | null
          proximite_rayon_km?: number
          proximite_refus?: boolean
          testeur_vocal_at?: string | null
          updated_at?: string
          zone_commune?: string | null
          zone_consent_at?: string | null
          zone_lat?: number | null
          zone_lng?: number | null
          zone_rayon_km?: number | null
          zone_type?: string | null
        }
        Update: {
          alertes_email?: boolean
          avatar_url?: string | null
          created_at?: string
          detour_max_min?: number
          first_name?: string
          id?: string
          last_name?: string | null
          locale?: string
          niveau_notifications?: string
          phone?: string | null
          postal_code?: string | null
          proximite_rayon_km?: number
          proximite_refus?: boolean
          testeur_vocal_at?: string | null
          updated_at?: string
          zone_commune?: string | null
          zone_consent_at?: string | null
          zone_lat?: number | null
          zone_lng?: number | null
          zone_rayon_km?: number | null
          zone_type?: string | null
        }
        Relationships: []
      }
      volunteer_recognitions: {
        Row: {
          created_at: string
          id: string
          institution_id: string
          is_active: boolean
          rate_eur_per_km: number
          user_id: string
          valid_from: string
          valid_until: string | null
          vector_type: Database["public"]["Enums"]["volunteer_vector"]
        }
        Insert: {
          created_at?: string
          id?: string
          institution_id: string
          is_active?: boolean
          rate_eur_per_km: number
          user_id: string
          valid_from: string
          valid_until?: string | null
          vector_type: Database["public"]["Enums"]["volunteer_vector"]
        }
        Update: {
          created_at?: string
          id?: string
          institution_id?: string
          is_active?: boolean
          rate_eur_per_km?: number
          user_id?: string
          valid_from?: string
          valid_until?: string | null
          vector_type?: Database["public"]["Enums"]["volunteer_vector"]
        }
        Relationships: [
          {
            foreignKeyName: "volunteer_recognitions_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "volunteer_recognitions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      hub_trips_view: {
        Row: {
          children_count: number | null
          departure_zone: string | null
          destination_label: string | null
          destination_place_id: string | null
          direction: Database["public"]["Enums"]["trip_direction"] | null
          driver_first_name: string | null
          driver_id: string | null
          hub_id: string | null
          id: string | null
          meeting_point_id: string | null
          origin_label: string | null
          scheduled_at: string | null
          seats_available: number | null
          status: Database["public"]["Enums"]["trip_status"] | null
        }
        Insert: {
          children_count?: never
          departure_zone?: never
          destination_label?: never
          destination_place_id?: string | null
          direction?: Database["public"]["Enums"]["trip_direction"] | null
          driver_first_name?: never
          driver_id?: string | null
          hub_id?: string | null
          id?: string | null
          meeting_point_id?: string | null
          origin_label?: never
          scheduled_at?: string | null
          seats_available?: number | null
          status?: Database["public"]["Enums"]["trip_status"] | null
        }
        Update: {
          children_count?: never
          departure_zone?: never
          destination_label?: never
          destination_place_id?: string | null
          direction?: Database["public"]["Enums"]["trip_direction"] | null
          driver_first_name?: never
          driver_id?: string | null
          hub_id?: string | null
          id?: string | null
          meeting_point_id?: string | null
          origin_label?: never
          scheduled_at?: string | null
          seats_available?: number | null
          status?: Database["public"]["Enums"]["trip_status"] | null
        }
        Relationships: [
          {
            foreignKeyName: "trips_destination_place_id_fkey"
            columns: ["destination_place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_meeting_point_id_fkey"
            columns: ["meeting_point_id"]
            isOneToOne: false
            referencedRelation: "meeting_points"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_family_link: { Args: { p_link: string }; Returns: undefined }
      accept_household_invitation: {
        Args: { p_token: string }
        Returns: string
      }
      accept_hub_link: { Args: { p_relation: string }; Returns: undefined }
      accept_need_offer: { Args: { p_offer: string }; Returns: string }
      accept_rotation: {
        Args: { p_activity: string; p_agreement: string }
        Returns: string
      }
      accept_trip_request: { Args: { p_request: string }; Returns: undefined }
      add_parent_place: {
        Args: {
          p_aliases: string[]
          p_force?: boolean
          p_household?: string
          p_label: string
          p_lat: number
          p_lng: number
          p_municipality?: string
          p_postal_code?: string
          p_street: string
          p_type: string
          p_website: string
        }
        Returns: Json
      }
      add_place_alias: {
        Args: { p_place: string; p_surnom: string }
        Returns: string[]
      }
      approve_trip_request_proposal: {
        Args: { p_proposal: string }
        Returns: string
      }
      ask_household: { Args: { p_trip: string }; Returns: string }
      auth_admin_household_ids: { Args: never; Returns: string[] }
      auth_household_ids: { Args: never; Returns: string[] }
      auth_household_member_ids: { Args: never; Returns: string[] }
      auth_hub_admin_ids: { Args: never; Returns: string[] }
      auth_hub_ids: { Args: never; Returns: string[] }
      auth_hub_member_user_ids: { Args: never; Returns: string[] }
      auth_linked_hub_ids: { Args: never; Returns: string[] }
      auth_rotation_ids: { Args: never; Returns: string[] }
      block_household_from_request: {
        Args: { p_request: string }
        Returns: undefined
      }
      block_reserved_requests: {
        Args: { p_me: string; p_other: string }
        Returns: string[]
      }
      book_trip_offer: {
        Args: {
          p_booster?: string
          p_child: string
          p_dropoff_label: string
          p_dropoff_mode: string
          p_receiver_name?: string
          p_trip: string
        }
        Returns: string
      }
      brussels_label: { Args: { ts: string }; Returns: string }
      cancel_need: { Args: { p_trip: string }; Returns: undefined }
      changer_alertes_email: { Args: { p_actif: boolean }; Returns: undefined }
      changer_niveau_notifications: {
        Args: { p_niveau: string }
        Returns: string
      }
      child_belongs_to_household: {
        Args: { p_child: string; p_household: string }
        Returns: boolean
      }
      compute_impact_snapshots: { Args: { p_month?: string }; Returns: number }
      compute_institution_metrics: {
        Args: { p_month?: string }
        Returns: number
      }
      create_share_link: {
        Args: { p_channel: string; p_hub: string; p_trip: string }
        Returns: string
      }
      declare_trip_event: {
        Args: {
          p_child?: string
          p_corrects?: string
          p_eta?: string
          p_kind: string
          p_note?: string
          p_trip: string
        }
        Returns: string
      }
      declare_trip_event_base: {
        Args: {
          p_child?: string
          p_corrects?: string
          p_eta?: string
          p_kind: string
          p_note?: string
          p_trip: string
        }
        Returns: string
      }
      decline_household_invitation: {
        Args: { p_token: string }
        Returns: undefined
      }
      decline_rotation: { Args: { p_agreement: string }; Returns: undefined }
      default_rotation_end: { Args: { p_from: string }; Returns: string }
      delete_activity: {
        Args: { p_activity: string; p_dry_run?: boolean }
        Returns: {
          annules: number
          retires: number
        }[]
      }
      detect_opportunities: { Args: never; Returns: number }
      distance_km: {
        Args: { a_lat: number; a_lng: number; b_lat: number; b_lng: number }
        Returns: number
      }
      driver_visible_to_me: { Args: { p_driver: string }; Returns: boolean }
      driver_withdraw: {
        Args: { p_reason?: string; p_trip: string }
        Returns: string
      }
      enregistrer_appareil_push: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string }
        Returns: undefined
      }
      erase_user: { Args: { p_user: string }; Returns: undefined }
      escalate_withdrawals: { Args: never; Returns: number }
      expire_trip_requests: { Args: never; Returns: number }
      export_mes_donnees: { Args: never; Returns: Json }
      geo_km: {
        Args: { a_lat: number; a_lng: number; b_lat: number; b_lng: number }
        Returns: number
      }
      heure_bxl: { Args: { ts: string }; Returns: string }
      household_invitation_preview: {
        Args: { p_token: string }
        Returns: {
          already_in_household: boolean
          expired: boolean
          household_name: string
          inviter_first_name: string
        }[]
      }
      household_on_holiday: {
        Args: { p_day: string; p_household: string }
        Returns: boolean
      }
      households_blocked: {
        Args: { p_a: string; p_b: string }
        Returns: boolean
      }
      households_common_hub: {
        Args: { p_a: string; p_b: string }
        Returns: string
      }
      households_rode_together: {
        Args: { p_a: string; p_b: string; p_except_need: string }
        Returns: boolean
      }
      hub_carte: { Args: { p_hub: string }; Returns: Json }
      hub_create_first_meeting_point: {
        Args: { p_hub: string }
        Returns: string
      }
      hub_for_join_code: {
        Args: { p_code: string }
        Returns: {
          id: string
          kind: Database["public"]["Enums"]["hub_kind"]
          municipality: string
          name: string
        }[]
      }
      hub_links_for_admin: {
        Args: { p_hub: string }
        Returns: {
          other_hub_name: string
          relation_id: string
          sens: string
          statut: string
        }[]
      }
      hub_meeting_points_for_me: {
        Args: { p_hub: string }
        Returns: {
          description: string
          distance_km: number
          familles: number
          id: string
          is_default: boolean
          label: string
          lat: number
          lng: number
          mien: boolean
          photo_url: string
          rayon_km: number
          statut: string
          suggere: boolean
        }[]
      }
      hub_member_profiles: {
        Args: { p_hub: string }
        Returns: {
          first_name: string
          is_admin: boolean
          last_name: string
          user_id: string
          validated_at: string
        }[]
      }
      hub_trip_children_count: { Args: { p_trip: string }; Returns: number }
      hub_trip_matching_needs_count: {
        Args: { p_trip: string }
        Returns: number
      }
      hub_user_first_name: { Args: { p_user: string }; Returns: string }
      inscrire_testeur_vocal: { Args: { p_actif?: boolean }; Returns: string }
      is_need_offer_party: { Args: { p_offer: string }; Returns: boolean }
      is_trip_participant: { Args: { p_trip: string }; Returns: boolean }
      is_trip_request_participant: {
        Args: { p_request: string }
        Returns: boolean
      }
      jour_bxl: { Args: { ts: string }; Returns: string }
      leave_household: { Args: { p_household: string }; Returns: undefined }
      libelle_avec_numero_maison: { Args: { p: string }; Returns: boolean }
      mark_notifications_seen: { Args: { p_ids: string[] }; Returns: undefined }
      mark_week_filled: {
        Args: { p_household: string; p_week_start: string }
        Returns: undefined
      }
      meeting_point_set_default: {
        Args: { p_meeting_point: string }
        Returns: undefined
      }
      mooves_amount_for_band: {
        Args: { p_band: Database["public"]["Enums"]["distance_band"] }
        Returns: number
      }
      mooves_amount_for_distance: { Args: { p_km: number }; Returns: number }
      mooves_apply_movement: {
        Args: {
          p_amount: number
          p_grant?: string
          p_movement: Database["public"]["Enums"]["moove_movement"]
          p_reason?: string
          p_trip?: string
          p_user: string
        }
        Returns: undefined
      }
      mooves_grant_initial_balance: {
        Args: { p_user: string }
        Returns: undefined
      }
      move_trip_occurrence: {
        Args: { p_new_at: string; p_trip: string }
        Returns: undefined
      }
      my_child_reservations: {
        Args: { p_from: string; p_to: string }
        Returns: {
          child_id: string
          direction: Database["public"]["Enums"]["trip_direction"]
          driver_first_name: string
          dropoff_label: string
          hub_name: string
          pickup_label: string
          request_id: string
          scheduled_at: string
          trip_id: string
        }[]
      }
      my_family_relations: {
        Args: never
        Returns: {
          created_at: string
          id: string
          kind: string
          other_household_name: string
          proposed_by_me: boolean
          status: string
        }[]
      }
      my_household_for_request: { Args: { p_request: string }; Returns: string }
      my_trip_display: {
        Args: { p_trips: string[] }
        Returns: {
          annule: boolean
          shown_at: string
          termine: boolean
          trip_id: string
        }[]
      }
      need_meeting_options: {
        Args: { p_trip: string }
        Returns: {
          id: string
          is_default: boolean
          is_usual: boolean
          kind: string
          label: string
        }[]
      }
      need_messages_for: {
        Args: { p_offer: string }
        Returns: {
          author_first_name: string
          body: string
          created_at: string
          id: string
          mine: boolean
        }[]
      }
      need_offers_detail: {
        Args: { p_trip: string }
        Returns: {
          car_complete: boolean
          created_at: string
          deja_ensemble: boolean
          detour_min: number
          driver_first_name: string
          hub_name: string
          offer_id: string
          retour_aussi: boolean
          retour_demande: boolean
          status: string
        }[]
      }
      need_offers_for_trip: {
        Args: { p_trip: string }
        Returns: {
          created_at: string
          driver_first_name: string
          hub_name: string
          offer_id: string
          status: string
        }[]
      }
      need_rdv: { Args: { p_need: string }; Returns: Json }
      needs_for_me: {
        Args: never
        Returns: {
          activity_label: string
          children_count: number
          departure_zone: string
          direction: Database["public"]["Enums"]["trip_direction"]
          hub_name: string
          meeting_point_label: string
          my_offer_status: string
          need_id: string
          need_status: string
          parent_first_name: string
          place_label: string
          scheduled_at: string
        }[]
      }
      needs_for_me_details: {
        Args: never
        Returns: {
          activity_lat: number
          activity_lng: number
          need_id: string
          rdv_lat: number
          rdv_lng: number
          return_requested: boolean
          trips_together: number
        }[]
      }
      next_school_holiday: { Args: { p_from: string }; Returns: string }
      normaliser_lieu: { Args: { p: string }; Returns: string }
      note_call_attempt: {
        Args: { p_result: string; p_trip: string }
        Returns: string
      }
      notification_importante: { Args: { p_kind: string }; Returns: boolean }
      notify: {
        Args: {
          p_body: string
          p_dedup: string
          p_kind: string
          p_request: string
          p_title: string
          p_trip: string
          p_user: string
        }
        Returns: undefined
      }
      notify_upcoming_trips: { Args: never; Returns: number }
      offer_for_need: { Args: { p_need: string }; Returns: undefined }
      open_trip_request_discussion: {
        Args: { p_request: string }
        Returns: undefined
      }
      path_hub_candidates: {
        Args: { p_trip: string }
        Returns: {
          besoin_arrivee_lat: number
          besoin_arrivee_lng: number
          besoin_depart_lat: number
          besoin_depart_lng: number
          children_count: number
          departure_zone: string
          destination_label: string
          destination_place_id: string
          detour_max_min: number
          direction: Database["public"]["Enums"]["trip_direction"]
          driver_first_name: string
          driver_id: string
          ecart_max_min: number
          hub_id: string
          hub_name: string
          id: string
          meeting_point_id: string
          offre_arrivee_lat: number
          offre_arrivee_lng: number
          offre_depart_lat: number
          offre_depart_lng: number
          origin_label: string
          scheduled_at: string
          seats_available: number
          status: Database["public"]["Enums"]["trip_status"]
          temps_en_plus_max_min: number
        }[]
      }
      process_household_asks: { Args: never; Returns: number }
      propose_family_link: { Args: { p_request: string }; Returns: undefined }
      propose_hub_link: {
        Args: { p_from: string; p_join_code: string }
        Returns: string
      }
      propose_meeting_point: {
        Args: {
          p_description?: string
          p_force?: boolean
          p_hub: string
          p_label: string
          p_lat?: number
          p_lng?: number
          p_place?: string
        }
        Returns: Json
      }
      propose_rotation: {
        Args: {
          p_ends_on: string
          p_households: string[]
          p_hub: string
          p_pattern: string
          p_slots: Json
          p_trip: string
        }
        Returns: string
      }
      propose_rotation_stage: {
        Args: {
          p_ends_on: string
          p_households: string[]
          p_hub: string
          p_split: string
          p_starts_on: string
          p_trip: string
          p_weekend?: boolean
        }
        Returns: string
      }
      propose_trip_request_terms: {
        Args: {
          p_booster: string
          p_dropoff_label: string
          p_dropoff_mode?: string
          p_emergency: string
          p_note?: string
          p_pickup_at: string
          p_pickup_label: string
          p_receiver_name: string
          p_relay_adult?: string
          p_relay_at?: string
          p_relay_label?: string
          p_request: string
        }
        Returns: string
      }
      proximity_intermediary: {
        Args: { p_other: string }
        Returns: {
          common_hub_name: string
          intermediary_first_name: string
          intermediary_id: string
          sens: string
        }[]
      }
      proximity_widened_trips: {
        Args: { p_trip: string }
        Returns: {
          children_count: number
          common_hub_name: string
          destination_label: string
          direction: Database["public"]["Enums"]["trip_direction"]
          distance_km: number
          driver_first_name: string
          driver_id: string
          id: string
          intermediary_first_name: string
          intermediary_id: string
          meeting_point_id: string
          origin_label: string
          rayon_km: number
          scheduled_at: string
          seats_available: number
          sens: string
          status: Database["public"]["Enums"]["trip_status"]
        }[]
      }
      publish_need: { Args: { p_trip: string }; Returns: string }
      publish_need_at: {
        Args: { p_place?: string; p_point?: string; p_trip: string }
        Returns: string
      }
      purge_donnees_expirees: { Args: never; Returns: Json }
      rechercher_annuaire: {
        Args: { p_lat?: number; p_lng?: number; p_texte: string }
        Returns: {
          address: string
          external_place_id: string
          id: string
          label: string
          lat: number
          lng: number
          municipality: string
          postal_code: string
          surnom: string
        }[]
      }
      reconcile_activity_trips: {
        Args: {
          p_expected: Json
          p_from: string
          p_household: string
          p_until: string
        }
        Returns: {
          a_traiter: number
          deplaces: number
          propositions: number
          retires: number
        }[]
      }
      record_api_call: { Args: { p_service: string }; Returns: number }
      record_share_link_event: {
        Args: { p_kind: string; p_token: string }
        Returns: undefined
      }
      refuse_trip_request: { Args: { p_request: string }; Returns: undefined }
      reject_trip_request_proposal: {
        Args: { p_proposal: string }
        Returns: undefined
      }
      relancer_need: { Args: { p_trip: string }; Returns: number }
      renew_rotation: { Args: { p_agreement: string }; Returns: string }
      request_counterpart_blocked_by_me: {
        Args: { p_request: string }
        Returns: boolean
      }
      request_counterpart_household: {
        Args: { p_request: string }
        Returns: string
      }
      reserve_trip_request: { Args: { p_request: string }; Returns: undefined }
      reserved_trips_with_counterpart: {
        Args: { p_request: string }
        Returns: number
      }
      rotation_apply: { Args: { p_agreement: string }; Returns: undefined }
      rotation_candidate_families: {
        Args: { p_hub: string }
        Returns: {
          household_id: string
          label: string
        }[]
      }
      rotation_families: {
        Args: { p_agreement: string }
        Returns: {
          household_id: string
          label: string
          mine: boolean
        }[]
      }
      rotation_household_in_hub: {
        Args: { p_household: string; p_hub: string }
        Returns: boolean
      }
      rotation_my_circles: {
        Args: never
        Returns: {
          hub_id: string
          name: string
          other_families: number
        }[]
      }
      rotation_overview: {
        Args: never
        Returns: {
          agreement_id: string
          awaiting_me: boolean
          balance: string
          direction: Database["public"]["Enums"]["trip_direction"]
          ends_on: string
          families: string
          hub_name: string
          kind: string
          label: string
          my_days: number
          my_household_id: string
          past_total: number
          pattern: string
          split: string
          starts_on: string
          status: string
          waiting_count: number
        }[]
      }
      rotation_plan: { Args: { p_agreement: string }; Returns: undefined }
      rotation_stage_table: {
        Args: { p_agreement: string }
        Returns: undefined
      }
      rotation_swap_cell: {
        Args: {
          p_agreement: string
          p_date: string
          p_direction: Database["public"]["Enums"]["trip_direction"]
          p_household: string
        }
        Returns: undefined
      }
      rotation_take_over: { Args: { p_trip: string }; Returns: undefined }
      rotation_upcoming: {
        Args: { p_agreement: string }
        Returns: {
          direction: Database["public"]["Enums"]["trip_direction"]
          driver_household_id: string
          family: string
          mine: boolean
          on_date: string
          sans_conducteur: boolean
          state: string
          trip_id: string
        }[]
      }
      school_holiday_periods: {
        Args: { p_calendrier: string }
        Returns: {
          au: string
          du: string
          nom: string
        }[]
      }
      send_need_message: {
        Args: { p_body: string; p_offer: string }
        Returns: string
      }
      send_trip_thanks: {
        Args: { p_body: string; p_trip: string }
        Returns: undefined
      }
      set_departure_zone: {
        Args: {
          p_commune: string
          p_lat: number
          p_lng: number
          p_rayon: number
          p_type: string
        }
        Returns: undefined
      }
      set_household_recap: {
        Args: {
          p_heure: number
          p_household: string
          p_jour: number
          p_rappel: number
        }
        Returns: undefined
      }
      set_household_school_calendar: {
        Args: { p_calendrier: string; p_household: string }
        Returns: undefined
      }
      set_proximity_settings: {
        Args: { p_rayon: number; p_refus: boolean }
        Returns: undefined
      }
      share_link_preview: {
        Args: { p_token: string }
        Returns: {
          direction: Database["public"]["Enums"]["trip_direction"]
          hub_name: string
          lieu: string
          scheduled_at: string
        }[]
      }
      stop_activity_series: {
        Args: { p_activity: string; p_from: string }
        Returns: {
          annules: number
          conserves: number
        }[]
      }
      suivre_trajet: {
        Args: { p_actif: boolean; p_trip: string }
        Returns: boolean
      }
      texte_cercle: { Args: { p: string }; Returns: string }
      trip_arrival_margin: { Args: { p_trip: string }; Returns: number }
      trip_carte: { Args: { p_trip: string }; Returns: Json }
      trip_child_custody: {
        Args: { p_child: string; p_trip: string }
        Returns: string
      }
      trip_child_household_match: {
        Args: { p_child: string; p_trip: string }
        Returns: boolean
      }
      trip_child_hub_request_accepted: {
        Args: { p_child: string; p_trip: string }
        Returns: boolean
      }
      trip_children_aboard: {
        Args: { p_trip: string }
        Returns: {
          child_id: string
          first_name: string
          is_own_child: boolean
        }[]
      }
      trip_day_sheet: { Args: { p_trip: string }; Returns: Json }
      trip_day_sheet_base: { Args: { p_trip: string }; Returns: Json }
      trip_event_active: { Args: { p_event: string }; Returns: boolean }
      trip_fiche_extras: { Args: { p_trip: string }; Returns: Json }
      trip_hidden_by_block: {
        Args: { p_trip_household: string }
        Returns: boolean
      }
      trip_is_finished: { Args: { p_trip: string }; Returns: boolean }
      trip_labels_similar: { Args: { a: string; b: string }; Returns: boolean }
      trip_meeting_point_in_hub: {
        Args: { p_hub: string; p_mp: string }
        Returns: boolean
      }
      trip_offer_preview: {
        Args: { p_trip: string }
        Returns: {
          boosters: number
          pickup_at: string
          pickup_label: string
        }[]
      }
      trip_open_in_my_hubs: { Args: { p_trip: string }; Returns: boolean }
      trip_open_via_intermediary: { Args: { p_trip: string }; Returns: boolean }
      trip_participant_households: {
        Args: { p_trip: string }
        Returns: string[]
      }
      trip_public_place: { Args: { p_trip: string }; Returns: string }
      trip_replacement_status: {
        Args: { p_trip: string }
        Returns: {
          since: string
          stage: string
        }[]
      }
      trip_request_allowed: {
        Args: { p_household: string; p_trip: string }
        Returns: boolean
      }
      trip_request_child_booster: {
        Args: { p_request: string }
        Returns: boolean
      }
      trip_request_deadline: {
        Args: { p_max: string; p_trip: string }
        Returns: string
      }
      trip_request_driver_household: {
        Args: { p_request: string }
        Returns: string
      }
      trip_request_first_contact: {
        Args: { p_request: string }
        Returns: boolean
      }
      trip_time_for_user: {
        Args: { p_trip: string; p_user: string }
        Returns: string
      }
      user_suspended: {
        Args: { p_from: string; p_to: string; p_user: string }
        Returns: boolean
      }
      validate_meeting_point: { Args: { p_mp: string }; Returns: undefined }
      weekly_recap_tick: { Args: { p_now?: string }; Returns: number }
      withdraw_need_offer: { Args: { p_need: string }; Returns: undefined }
      withdraw_trip_request: { Args: { p_request: string }; Returns: undefined }
      withdraw_trip_request_approval: {
        Args: { p_proposal: string }
        Returns: undefined
      }
      write_to_intermediary: {
        Args: { p_body: string; p_trip: string }
        Returns: undefined
      }
    }
    Enums: {
      channel_type: "cercle_intime" | "hub" | "broadcast_institutionnel"
      consent_type:
        | "inscription"
        | "cercle_intime"
        | "hub"
        | "communications_institutionnelles"
        | "photo_enfant"
      distance_band: "courte" | "moyenne" | "longue"
      household_role:
        | "parent"
        | "beau_parent"
        | "grand_parent"
        | "autre_referent"
      hub_kind: "ecole" | "club" | "quartier" | "conservatoire" | "autre"
      hub_status: "solo" | "active" | "structured"
      moove_movement:
        | "gain"
        | "usage"
        | "ajustement"
        | "fonds_solidarite"
        | "solde_initial"
      report_status: "ouvert" | "en_cours" | "resolu" | "clos"
      trip_direction: "aller" | "retour"
      trip_request_status:
        | "en_attente"
        | "en_discussion"
        | "accepte"
        | "refuse"
        | "annule"
        | "expire"
      trip_status:
        | "couvert"
        | "couvert_ouvert"
        | "partiellement_couvert"
        | "conditionnel"
        | "non_couvert"
        | "annule"
      volunteer_vector: "club" | "po_ecole" | "commune" | "association_parents"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      channel_type: ["cercle_intime", "hub", "broadcast_institutionnel"],
      consent_type: [
        "inscription",
        "cercle_intime",
        "hub",
        "communications_institutionnelles",
        "photo_enfant",
      ],
      distance_band: ["courte", "moyenne", "longue"],
      household_role: [
        "parent",
        "beau_parent",
        "grand_parent",
        "autre_referent",
      ],
      hub_kind: ["ecole", "club", "quartier", "conservatoire", "autre"],
      hub_status: ["solo", "active", "structured"],
      moove_movement: [
        "gain",
        "usage",
        "ajustement",
        "fonds_solidarite",
        "solde_initial",
      ],
      report_status: ["ouvert", "en_cours", "resolu", "clos"],
      trip_direction: ["aller", "retour"],
      trip_request_status: [
        "en_attente",
        "en_discussion",
        "accepte",
        "refuse",
        "annule",
        "expire",
      ],
      trip_status: [
        "couvert",
        "couvert_ouvert",
        "partiellement_couvert",
        "conditionnel",
        "non_couvert",
        "annule",
      ],
      volunteer_vector: ["club", "po_ecole", "commune", "association_parents"],
    },
  },
} as const

