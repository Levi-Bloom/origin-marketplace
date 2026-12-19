// Hand-written to match supabase/migrations. Once your project is linked, regenerate with:
//   npx supabase gen types typescript --linked > src/lib/database.types.ts

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Species =
  | 'cattle'
  | 'bison'
  | 'sheep'
  | 'goats'
  | 'swine'
  | 'horses'
  | 'poultry'
  | 'rabbits'
  | 'alpacas_llamas'
  | 'other';
type AnimalSex = 'male' | 'female' | 'castrated' | 'mixed' | 'unknown';
type PriceType = 'each' | 'per_lb' | 'lot';
type ListingStatus = 'draft' | 'active' | 'pending' | 'sold' | 'removed';
type ListingDocType = 'health_certificate' | 'registration' | 'test_results' | 'other';
type OrderStatus = 'awaiting_payment' | 'paid' | 'picked_up' | 'released' | 'disputed' | 'refunded' | 'canceled';

type ProfileRow = {
  id: string;
  display_name: string | null;
  farm_name: string | null;
  phone: string | null;
  city: string | null;
  state: string | null;
  latitude: number | null;
  longitude: number | null;
  verified: boolean;
  stripe_account_id: string | null;
  payouts_enabled: boolean;
  created_at: string;
  updated_at: string;
};

type ListingRow = {
  id: string;
  seller_id: string;
  title: string;
  species: Species;
  breed: string | null;
  sex: AnimalSex;
  age_months: number | null;
  weight_lbs: number | null;
  head_count: number;
  price_cents: number;
  price_type: PriceType;
  official_ids: string[];
  description: string | null;
  city: string | null;
  state: string | null;
  latitude: number | null;
  longitude: number | null;
  status: ListingStatus;
  created_at: string;
  updated_at: string;
};

type ListingPhotoRow = {
  id: string;
  listing_id: string;
  storage_path: string;
  sort_order: number;
  created_at: string;
};

type ListingDocRow = {
  id: string;
  listing_id: string;
  doc_type: ListingDocType;
  storage_path: string;
  created_at: string;
};

type ConversationRow = {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  last_message_at: string;
  created_at: string;
};

type MessageRow = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string | null;
  image_path: string | null;
  created_at: string;
  read_at: string | null;
};

type OrderRow = {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  amount_cents: number;
  fee_cents: number;
  stripe_payment_intent_id: string | null;
  stripe_charge_id: string | null;
  stripe_transfer_id: string | null;
  stripe_refund_id: string | null;
  status: OrderStatus;
  paid_at: string | null;
  picked_up_at: string | null;
  release_after: string | null;
  released_at: string | null;
  disputed_at: string | null;
  dispute_reason: string | null;
  refunded_at: string | null;
  canceled_at: string | null;
  created_at: string;
  updated_at: string;
};

type ReportRow = {
  id: string;
  reporter_id: string;
  listing_id: string | null;
  reported_user_id: string | null;
  reason: string;
  created_at: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolved_at: string | null;
  resolved_by: string | null;
  resolution_note: string | null;
};

type PushTokenRow = {
  token: string;
  user_id: string;
  platform: 'ios' | 'android' | 'web';
  updated_at: string;
};

export type OrderSummaryRow = {
  id: string;
  listing_id: string;
  listing_title: string;
  cover_path: string | null;
  i_am_seller: boolean;
  other_name: string;
  amount_cents: number;
  fee_cents: number;
  status: OrderStatus;
  created_at: string;
  paid_at: string | null;
  picked_up_at: string | null;
  release_after: string | null;
  released_at: string | null;
  dispute_reason: string | null;
};

export type AdminReportRow = {
  id: string;
  created_at: string;
  reason: string;
  reporter_name: string;
  listing_id: string | null;
  listing_title: string | null;
  listing_status: ListingStatus | null;
  reported_user_id: string | null;
  reported_name: string;
};

export type AdminDisputeRow = {
  id: string;
  listing_title: string;
  buyer_name: string;
  seller_name: string;
  amount_cents: number;
  dispute_reason: string | null;
  disputed_at: string | null;
};

type SavedListingRow = {
  user_id: string;
  listing_id: string;
  created_at: string;
};

export type ListingSearchRow = {
  id: string;
  title: string;
  species: Species;
  breed: string | null;
  sex: AnimalSex;
  age_months: number | null;
  weight_lbs: number | null;
  head_count: number;
  price_cents: number;
  price_type: PriceType;
  city: string | null;
  state: string | null;
  created_at: string;
  cover_path: string | null;
  has_health_cert: boolean;
  is_registered: boolean;
  seller_verified: boolean;
  distance_miles: number | null;
  total_count: number;
};

export type ConversationSummaryRow = {
  conversation_id: string;
  listing_id: string;
  listing_title: string;
  cover_path: string | null;
  other_user_id: string;
  other_name: string;
  i_am_seller: boolean;
  last_body: string | null;
  last_has_image: boolean;
  last_from_me: boolean;
  last_message_at: string;
  unread_count: number;
};

export type SearchSort = 'nearest' | 'newest' | 'price_low' | 'price_high';

/** Columns with a database default become optional on insert. */
type Insertable<Row, Required extends keyof Row> = Pick<Row, Required> & Partial<Omit<Row, Required>>;

type Table<Row, Required extends keyof Row> = {
  Row: Row;
  Insert: Insertable<Row, Required>;
  Update: Partial<Row>;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<ProfileRow, 'id'>;
      listings: Table<ListingRow, 'seller_id' | 'title' | 'species' | 'price_cents'>;
      listing_photos: Table<ListingPhotoRow, 'listing_id' | 'storage_path'>;
      listing_docs: Table<ListingDocRow, 'listing_id' | 'doc_type' | 'storage_path'>;
      conversations: Table<ConversationRow, 'listing_id' | 'buyer_id' | 'seller_id'>;
      messages: Table<MessageRow, 'conversation_id' | 'sender_id'>;
      orders: Table<OrderRow, 'listing_id' | 'buyer_id' | 'seller_id' | 'amount_cents'>;
      reports: Table<ReportRow, 'reporter_id' | 'reason'>;
      saved_listings: Table<SavedListingRow, 'user_id' | 'listing_id'>;
      push_tokens: Table<PushTokenRow, 'token' | 'user_id' | 'platform'>;
    };
    Views: { [_ in never]: never };
    Functions: {
      get_my_profile: { Args: Record<string, never>; Returns: ProfileRow[] };
      my_conversations: { Args: Record<string, never>; Returns: ConversationSummaryRow[] };
      my_orders: { Args: Record<string, never>; Returns: OrderSummaryRow[] };
      is_admin: { Args: Record<string, never>; Returns: boolean };
      admin_reports: { Args: Record<string, never>; Returns: AdminReportRow[] };
      admin_disputes: { Args: Record<string, never>; Returns: AdminDisputeRow[] };
      register_push_token: { Args: { p_token: string; p_platform: 'ios' | 'android' | 'web' }; Returns: undefined };
      search_listings: {
        Args: {
          p_lat?: number;
          p_lng?: number;
          p_radius_miles?: number;
          p_species?: Species[];
          p_query?: string;
          p_min_cents?: number;
          p_max_cents?: number;
          p_health_cert?: boolean;
          p_registered?: boolean;
          p_verified?: boolean;
          p_sort?: SearchSort;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: ListingSearchRow[];
      };
    };
    Enums: {
      species: Species;
      animal_sex: AnimalSex;
      price_type: PriceType;
      listing_status: ListingStatus;
      listing_doc_type: ListingDocType;
      order_status: OrderStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row'];
export type Enums<T extends keyof Database['public']['Enums']> = Database['public']['Enums'][T];
