// API Data Models matching backend schemas

export interface SeatClassInfo {
  price: number;
  seats_available: number;
  seats_total: number;
}

export interface Flight {
  flight_id: number;
  origin: string;
  destination: string;
  departure_time: string;
  arrival_time: string;
  
  // Deprecated (kept for backward compatibility)
  price: number;
  seats_available: number;
  
  // New seat class information
  economy: SeatClassInfo;
  business: SeatClassInfo;
  galaxium: SeatClassInfo;
}

export interface Booking {
  booking_id: number;
  user_id: number;
  flight_id: number;
  seat_class: 'economy' | 'business' | 'galaxium';
  status: 'booked' | 'cancelled' | 'completed';
  booking_time: string;
  modified_at?: string;
  modification_count?: number;
  original_flight_id?: number;
  original_seat_class?: string;
}

export interface User {
  user_id: number;
  name: string;
  email: string;
}

// Request/Response types
export interface BookingRequest {
  user_id: number;
  name: string;
  flight_id: number;
  seat_class: 'economy' | 'business' | 'galaxium';
}

export interface ModifyBookingRequest {
  new_seat_class?: 'economy' | 'business' | 'galaxium';
  new_flight_id?: number;
}

// New type for seat class selection
export type SeatClass = 'economy' | 'business' | 'galaxium';

export interface SeatClassOption {
  id: SeatClass;
  name: string;
  description: string;
  icon: string;
  color: string;
}

export interface UserRegistration {
  name: string;
  email: string;
}

export interface ErrorResponse {
  success: false;
  error: string;
  error_code: string;
  details?: string;
}

// Extended types for UI
export interface BookingWithFlight extends Booking {
  flight?: Flight;
}

export interface FlightFilters {
  origin?: string;
  destination?: string;
  minPrice?: number;
  maxPrice?: number;
  searchTerm?: string;
}

// User context type
export interface UserContextType {
  user: User | null;
  setUser: (user: User | null) => void;
  logout: () => void;
}

// Made with Bob
