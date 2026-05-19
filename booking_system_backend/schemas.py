from pydantic import BaseModel, EmailStr, field_validator
from typing import Optional


class SeatClassInfo(BaseModel):
    """Information about a specific seat class"""
    price: int
    seats_available: int
    seats_total: int


class FlightOut(BaseModel):
    flight_id: int
    origin: str
    destination: str
    departure_time: str
    arrival_time: str
    
    # Deprecated fields (kept for backward compatibility)
    price: int
    seats_available: int
    
    # New seat class information
    economy: SeatClassInfo
    business: SeatClassInfo
    galaxium: SeatClassInfo

    class Config:
        from_attributes = True
    
    @classmethod
    def from_flight_model(cls, flight):
        """Convert Flight model to FlightOut schema"""
        return cls(
            flight_id=flight.flight_id,
            origin=flight.origin,
            destination=flight.destination,
            departure_time=flight.departure_time,
            arrival_time=flight.arrival_time,
            # Backward compatibility
            price=flight.economy_price,
            seats_available=(
                flight.economy_seats_available +
                flight.business_seats_available +
                flight.galaxium_seats_available
            ),
            # New class-specific data
            economy=SeatClassInfo(
                price=flight.economy_price,
                seats_available=flight.economy_seats_available,
                seats_total=flight.economy_seats_total
            ),
            business=SeatClassInfo(
                price=flight.business_price,
                seats_available=flight.business_seats_available,
                seats_total=flight.business_seats_total
            ),
            galaxium=SeatClassInfo(
                price=flight.galaxium_price,
                seats_available=flight.galaxium_seats_available,
                seats_total=flight.galaxium_seats_total
            )
        )


class BookingRequest(BaseModel):
    user_id: int
    name: str
    flight_id: int
    seat_class: str = 'economy'
    
    @field_validator('seat_class')
    @classmethod
    def validate_seat_class(cls, v):
        valid_classes = ['economy', 'business', 'galaxium']
        if v.lower() not in valid_classes:
            raise ValueError(f'seat_class must be one of {valid_classes}')
        return v.lower()


class BookingOut(BaseModel):
    booking_id: int
    user_id: int
    flight_id: int
    seat_class: str
    status: str
    booking_time: str
    modified_at: Optional[str] = None
    modification_count: int = 0
    original_flight_id: Optional[int] = None
    original_seat_class: Optional[str] = None

    class Config:
        from_attributes = True


class ModifyBookingRequest(BaseModel):
    new_seat_class: Optional[str] = None
    new_flight_id: Optional[int] = None
    
    @field_validator('new_seat_class')
    @classmethod
    def validate_seat_class(cls, v):
        if v is not None:
            valid_classes = ['economy', 'business', 'galaxium']
            if v.lower() not in valid_classes:
                raise ValueError(f'seat_class must be one of {valid_classes}')
            return v.lower()
        return v


class UserRegistration(BaseModel):
    name: str
    email: EmailStr


class UserOut(BaseModel):
    user_id: int
    name: str
    email: str

    class Config:
        from_attributes = True


class ErrorResponse(BaseModel):
    success: bool = False
    error: str
    error_code: str
    details: Optional[str] = None
