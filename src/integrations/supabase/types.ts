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
      accounts: {
        Row: {
          archived: boolean
          created_at: string
          id: string
          initial_balance: number
          institution: string | null
          is_savings: boolean
          name: string
          parent_account_id: string | null
          yield_rate: number | null
          type: Database["public"]["Enums"]["account_type"]
          updated_at: string
          user_id: string
          created_by: string | null
          person_id: string | null
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          created_at?: string
          id?: string
          initial_balance?: number
          institution?: string | null
          is_savings?: boolean
          name: string
          parent_account_id?: string | null
          yield_rate?: number | null
          type?: Database["public"]["Enums"]["account_type"]
          updated_at?: string
          user_id: string
          created_by?: string | null
          person_id?: string | null
        }
        Update: {
          archived?: boolean
          created_at?: string
          id?: string
          initial_balance?: number
          institution?: string | null
          is_savings?: boolean
          name?: string
          parent_account_id?: string | null
          yield_rate?: number | null
          type?: Database["public"]["Enums"]["account_type"]
          updated_at?: string
          user_id?: string
          created_by?: string | null
          person_id?: string | null
        }
        Relationships: []
      }
      assistant_messages: {
        Row: {
          created_at: string
          id: string
          parts: NonNullable<Json>
          role: string
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          parts?: NonNullable<Json>
          role: string
          thread_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          parts?: NonNullable<Json>
          role?: string
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "assistant_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_threads: {
        Row: {
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      budgets: {
        Row: {
          category_id: string
          created_at: string
          id: string
          limit_amount: number
          month: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          id?: string
          limit_amount: number
          month: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category_id?: string
          created_at?: string
          id?: string
          limit_amount?: number
          month?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budgets_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      cards: {
        Row: {
          archived: boolean
          closing_day: number
          created_at: string
          credit_limit: number
          due_day: number
          id: string
          institution: string | null
          name: string
          updated_at: string
          user_id: string
          created_by: string | null
          person_id: string | null
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          closing_day?: number
          created_at?: string
          credit_limit?: number
          due_day?: number
          id?: string
          institution?: string | null
          name: string
          updated_at?: string
          user_id: string
          created_by?: string | null
          person_id?: string | null
        }
        Update: {
          archived?: boolean
          closing_day?: number
          created_at?: string
          credit_limit?: number
          due_day?: number
          id?: string
          institution?: string | null
          name?: string
          updated_at?: string
          user_id?: string
          created_by?: string | null
          person_id?: string | null
        }
        Relationships: []
      }
      categories: {
        Row: {
          archived: boolean
          color: string | null
          created_at: string
          icon: string | null
          id: string
          kind: Database["public"]["Enums"]["tx_kind"]
          name: string
          parent_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          color?: string | null
          created_at?: string
          icon?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["tx_kind"]
          name: string
          parent_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          archived?: boolean
          color?: string | null
          created_at?: string
          icon?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["tx_kind"]
          name?: string
          parent_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      goals: {
        Row: {
          created_at: string
          current_amount: number
          deadline: string | null
          description: string | null
          id: string
          name: string
          status: Database["public"]["Enums"]["goal_status"]
          target_amount: number
          updated_at: string
          user_id: string
          created_by: string | null
          person_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_amount?: number
          deadline?: string | null
          description?: string | null
          id?: string
          name: string
          status?: Database["public"]["Enums"]["goal_status"]
          target_amount: number
          updated_at?: string
          user_id: string
          created_by?: string | null
          person_id?: string | null
        }
        Update: {
          created_at?: string
          current_amount?: number
          deadline?: string | null
          description?: string | null
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["goal_status"]
          target_amount?: number
          updated_at?: string
          user_id?: string
          created_by?: string | null
          person_id?: string | null
        }
        Relationships: []
      }
      installment_plans: {
        Row: {
          account_id: string | null
          card_id: string | null
          category_id: string | null
          created_at: string
          description: string
          first_due_date: string
          id: string
          installments_count: number
          total_amount: number
          updated_at: string
          user_id: string
          created_by: string | null
          person_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          card_id?: string | null
          category_id?: string | null
          created_at?: string
          description: string
          first_due_date: string
          id?: string
          installments_count: number
          total_amount: number
          updated_at?: string
          user_id: string
          created_by?: string | null
          person_id?: string | null
        }
        Update: {
          account_id?: string | null
          card_id?: string | null
          category_id?: string | null
          created_at?: string
          description?: string
          first_due_date?: string
          id?: string
          installments_count?: number
          total_amount?: number
          updated_at?: string
          user_id?: string
          created_by?: string | null
          person_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "installment_plans_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_plans_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_plans_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      investment_transactions: {
        Row: {
          amount: number
          created_at: string
          date: string
          id: string
          investment_id: string
          operation: string
          price: number
          quantity: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          date?: string
          id?: string
          investment_id: string
          operation?: string
          price?: number
          quantity?: number
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          date?: string
          id?: string
          investment_id?: string
          operation?: string
          price?: number
          quantity?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "investment_transactions_investment_id_fkey"
            columns: ["investment_id"]
            isOneToOne: false
            referencedRelation: "investments"
            referencedColumns: ["id"]
          },
        ]
      }
      investments: {
        Row: {
          avg_price: number
          created_at: string
          current_price: number
          id: string
          institution: string | null
          name: string
          notes: string | null
          purchase_date: string
          quantity: number
          type: Database["public"]["Enums"]["investment_type"]
          updated_at: string
          user_id: string
          created_by: string | null
          person_id: string | null
        }
        ComputedFields: never
        Insert: {
          avg_price?: number
          created_at?: string
          current_price?: number
          id?: string
          institution?: string | null
          name: string
          notes?: string | null
          purchase_date?: string
          quantity?: number
          type?: Database["public"]["Enums"]["investment_type"]
          updated_at?: string
          user_id: string
          created_by?: string | null
          person_id?: string | null
        }
        Update: {
          avg_price?: number
          created_at?: string
          current_price?: number
          id?: string
          institution?: string | null
          name?: string
          notes?: string | null
          purchase_date?: string
          quantity?: number
          type?: Database["public"]["Enums"]["investment_type"]
          updated_at?: string
          user_id?: string
          created_by?: string | null
          person_id?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          currency: string
          full_name: string | null
          id: string
          savings_target_rate: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          full_name?: string | null
          id: string
          savings_target_rate?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          full_name?: string | null
          id?: string
          savings_target_rate?: number
          updated_at?: string
        }
        Relationships: []
      }
      recurring_rules: {
        Row: {
          account_id: string | null
          amount: number
          card_id: string | null
          category_id: string | null
          created_at: string
          day_of_month: number | null
          description: string
          end_date: string | null
          frequency: Database["public"]["Enums"]["recurrence_freq"]
          id: string
          kind: Database["public"]["Enums"]["tx_kind"]
          notes: string | null
          paused: boolean
          start_date: string
          updated_at: string
          user_id: string
          created_by: string | null
          person_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount: number
          card_id?: string | null
          category_id?: string | null
          created_at?: string
          day_of_month?: number | null
          description: string
          end_date?: string | null
          frequency?: Database["public"]["Enums"]["recurrence_freq"]
          id?: string
          kind?: Database["public"]["Enums"]["tx_kind"]
          notes?: string | null
          paused?: boolean
          start_date?: string
          updated_at?: string
          user_id: string
          created_by?: string | null
          person_id?: string | null
        }
        Update: {
          account_id?: string | null
          amount?: number
          card_id?: string | null
          category_id?: string | null
          created_at?: string
          day_of_month?: number | null
          description?: string
          end_date?: string | null
          frequency?: Database["public"]["Enums"]["recurrence_freq"]
          id?: string
          kind?: Database["public"]["Enums"]["tx_kind"]
          notes?: string | null
          paused?: boolean
          start_date?: string
          updated_at?: string
          user_id?: string
          created_by?: string | null
          person_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recurring_rules_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_rules_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          account_id: string | null
          amount: number
          card_id: string | null
          category_id: string | null
          created_at: string
          date: string
          description: string
          id: string
          installment_number: number | null
          installment_plan_id: string | null
          installments_total: number | null
          kind: Database["public"]["Enums"]["tx_kind"]
          nature: Database["public"]["Enums"]["tx_nature"]
          notes: string | null
          paid: boolean
          payment_method: Database["public"]["Enums"]["payment_method"]
          recurring_rule_id: string | null
          to_account_id: string | null
          updated_at: string
          user_id: string
          created_by: string | null
          person_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount: number
          card_id?: string | null
          category_id?: string | null
          created_at?: string
          date?: string
          description: string
          id?: string
          installment_number?: number | null
          installment_plan_id?: string | null
          installments_total?: number | null
          kind: Database["public"]["Enums"]["tx_kind"]
          nature?: Database["public"]["Enums"]["tx_nature"]
          notes?: string | null
          paid?: boolean
          payment_method?: Database["public"]["Enums"]["payment_method"]
          recurring_rule_id?: string | null
          to_account_id?: string | null
          updated_at?: string
          user_id: string
          created_by?: string | null
          person_id?: string | null
        }
        Update: {
          account_id?: string | null
          amount?: number
          card_id?: string | null
          category_id?: string | null
          created_at?: string
          date?: string
          description?: string
          id?: string
          installment_number?: number | null
          installment_plan_id?: string | null
          installments_total?: number | null
          kind?: Database["public"]["Enums"]["tx_kind"]
          nature?: Database["public"]["Enums"]["tx_nature"]
          notes?: string | null
          paid?: boolean
          payment_method?: Database["public"]["Enums"]["payment_method"]
          recurring_rule_id?: string | null
          to_account_id?: string | null
          updated_at?: string
          user_id?: string
          created_by?: string | null
          person_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_installment_plan_id_fkey"
            columns: ["installment_plan_id"]
            isOneToOne: false
            referencedRelation: "installment_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_recurring_rule_id_fkey"
            columns: ["recurring_rule_id"]
            isOneToOne: false
            referencedRelation: "recurring_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_to_account_id_fkey"
            columns: ["to_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      account_type:
        | "CHECKING"
        | "SAVINGS"
        | "WALLET"
        | "DIGITAL"
        | "INVESTMENT"
        | "OTHER"
      goal_status: "ACTIVE" | "DONE" | "PAUSED" | "CANCELLED"
      investment_type:
        | "RENDA_FIXA"
        | "ACOES"
        | "FIIS"
        | "ETFS"
        | "CRIPTO"
        | "PREVIDENCIA"
        | "OUTROS"
      payment_method:
        | "CASH"
        | "DEBIT"
        | "CREDIT"
        | "PIX"
        | "TRANSFER"
        | "BOLETO"
        | "OTHER"
      recurrence_freq: "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY"
      tx_kind: "INCOME" | "EXPENSE" | "TRANSFER"
      tx_nature: "FIXED" | "ONE_TIME"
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
    Enums: {
      account_type: [
        "CHECKING",
        "SAVINGS",
        "WALLET",
        "DIGITAL",
        "INVESTMENT",
        "OTHER",
      ],
      goal_status: ["ACTIVE", "DONE", "PAUSED", "CANCELLED"],
      investment_type: [
        "RENDA_FIXA",
        "ACOES",
        "FIIS",
        "ETFS",
        "CRIPTO",
        "PREVIDENCIA",
        "OUTROS",
      ],
      payment_method: [
        "CASH",
        "DEBIT",
        "CREDIT",
        "PIX",
        "TRANSFER",
        "BOLETO",
        "OTHER",
      ],
      recurrence_freq: ["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"],
      tx_kind: ["INCOME", "EXPENSE", "TRANSFER"],
      tx_nature: ["FIXED", "ONE_TIME"],
    },
  },
} as const
