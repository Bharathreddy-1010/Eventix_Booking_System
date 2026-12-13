export type UserRole = 'user' | 'admin';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  created_at: string;
}

export type EventCategory = 'concert' | 'conference' | 'sports' | 'theatre';

export interface EventItem {
  id: number;
  created_by?: number | null;
  event_code: string;
  name: string;
  description: string;
  venue: string;
  category: EventCategory;
  event_date: string;
  ticket_price: number;
  seats_available: number;
  total_seats: number;
  image_url: string;
  created_at: string;
  updated_at: string;
}

export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  date_from?: string;
  date_to?: string;
  min_price?: string;
  max_price?: string;
}

export interface EventPayload {
  event_code: string;
  name: string;
  description?: string;
  venue: string;
  category: EventCategory;
  event_date: string;
  ticket_price: number;
  seats_available: number;
  image_url?: string;
}

export type PaymentMethod = 'upi' | 'netbanking' | 'card' | 'wallet' | 'direct';

export interface BookTicketPayload {
  tickets: number;
  payment_method?: PaymentMethod;
  payment_label?: string;
}

export interface BookingItem {
  id: number;
  user_id: number;
  event_id: number;
  tickets: number;
  ticket_price_at_booking: number;
  total_price: number;
  booking_date: string;
  status: 'confirmed' | 'cancelled';
  cancelled_at: string | null;
  payment_method?: PaymentMethod;
  payment_label?: string;
  payment_reference?: string;
  event: {
    id: number;
    event_code: string;
    name: string;
    venue: string;
    category: EventCategory;
    event_date: string;
    image_url: string;
  };
  user_name?: string;
  user_email?: string;
}

export interface AdminStats {
  total_events: number;
  upcoming_events: number;
  confirmed_bookings: number;
  cancelled_bookings: number;
  tickets_sold: number;
  total_revenue: number;
}

export interface AssistantPendingAction {
  type: 'book_tickets' | 'admin_create_event';
  eventId?: number;
  eventName?: string;
  eventCode?: string;
  draft?: Partial<EventPayload>;
  missingFields?: string[];
}

export interface AssistantAction {
  type: string;
  path?: string;
  label?: string;
  refresh?: Array<'events' | 'bookings' | 'admin'>;
}

export interface AssistantChatResponse {
  intent: string;
  provider: 'groq' | 'local';
  reply: string;
  action: AssistantAction | null;
  pendingAction: AssistantPendingAction | null;
  data?: {
    event?: EventItem;
    events?: EventItem[];
    booking?: BookingItem;
    bookings?: BookingItem[];
    stats?: AdminStats;
  };
  suggestions?: string[];
}
