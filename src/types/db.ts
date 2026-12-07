/**
 * Row types for the Part 6 tables (supabase/migrations/20261206010000_rides_requests_notifications.sql).
 * Money is integer paise. Dates are "YYYY-MM-DD", times "HH:MM:SS".
 * Route positions: 0 = origin, 1..n = stops, n+1 = destination.
 */

export type RideStatus = "open" | "full" | "confirmed" | "started" | "completed" | "cancelled" | "expired";
export type VehicleCategory = "car" | "suv";
export type JoinRequestStatus = "pending" | "accepted" | "rejected" | "withdrawn" | "cancelled" | "expired";
export type ParticipantStatus = "confirmed" | "cancelled";
export type NotificationType =
  | "request_received"
  | "request_accepted"
  | "request_rejected"
  | "request_withdrawn"
  | "participant_cancelled"
  | "ride_cancelled"
  | "ride_updated"
  | "ride_confirmed"
  | "ride_reopened"
  | "ride_completed"
  | "system"
  | "live_location";

export type RideRow = {
  id: string;
  publisher_id: string;
  origin: string;
  destination: string;
  departure_date: string;
  departure_time: string;
  vehicle_category: VehicleCategory;
  total_seats: number;
  available_seats: number;
  total_distance_km: number;
  estimated_total_cost_paise: number;
  status: RideStatus;
  description: string | null;
  cancel_reason: string | null;
  created_at: string;
  updated_at: string;
};

export type RideStopRow = {
  id: string;
  ride_id: string;
  stop_order: number;
  place_name: string;
  km_from_origin: number;
  planned_time: string | null;
};

export type JoinRequestRow = {
  id: string;
  ride_id: string;
  passenger_id: string;
  pickup_index: number;
  dropoff_index: number;
  seats_requested: number;
  message: string | null;
  status: JoinRequestStatus;
  estimated_contribution_paise: number;
  response_note: string | null;
  created_at: string;
  updated_at: string;
  responded_at: string | null;
};

export type RideParticipantRow = {
  id: string;
  ride_id: string;
  passenger_id: string;
  join_request_id: string;
  pickup_index: number;
  dropoff_index: number;
  seats: number;
  agreed_contribution_paise: number;
  status: ParticipantStatus;
  joined_at: string;
  cancelled_at: string | null;
};

export type NotificationRow = {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  ride_id: string | null;
  is_read: boolean;
  created_at: string;
  read_at: string | null;
};

export type SegmentSeats = {
  segment_index: number;
  from_name: string;
  to_name: string;
  km: number;
  booked: number;
  free: number;
};

/** A ride with its stops (ordered) and the publisher's display name. */
export type RideWithStops = RideRow & {
  stops: RideStopRow[];
  publisher_name: string;
};

/** Input for editing (the route can't change). */
export type UpdateRideInput = {
  departureDate: string;
  departureTime: string;
  vehicleCategory: VehicleCategory;
  totalSeats: number;
  estimatedCostPaise: number;
  description?: string;
};

/** Input for publishing (the database validates everything again). */
export type PublishRideInput = {
  origin: string;
  destination: string;
  departureDate: string;
  departureTime: string;
  vehicleCategory: VehicleCategory;
  totalSeats: number;
  totalDistanceKm: number;
  estimatedCostPaise: number;
  description?: string;
  stops: { placeName: string; kmFromOrigin: number; plannedTime?: string }[];
};
