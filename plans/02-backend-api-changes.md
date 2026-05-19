# Backend API Changes for Seat Classes

## Overview
Update backend services, schemas, and REST/MCP endpoints to support seat class selection and management. All changes must maintain backward compatibility during migration.

## Schema Changes (Pydantic Models)

### File: `booking_system_backend/schemas.py`

#### 1. Update FlightOut Schema
```python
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
    
    # Deprecated fields (keep for backward compatibility)
    price: int  # Will return economy price
    seats_available: int  # Will return total available seats
    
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
```

#### 2. Update BookingRequest Schema
```python
class BookingRequest(BaseModel):
    user_id: int
    name: str
    flight_id: int
    seat_class: str = 'economy'  # NEW: default to economy for backward compatibility
    
    @validator('seat_class')
    def validate_seat_class(cls, v):
        valid_classes = ['economy', 'business', 'galaxium']
        if v.lower() not in valid_classes:
            raise ValueError(f'seat_class must be one of {valid_classes}')
        return v.lower()
```

#### 3. Update BookingOut Schema
```python
class BookingOut(BaseModel):
    booking_id: int
    user_id: int
    flight_id: int
    seat_class: str  # NEW
    status: str
    booking_time: str

    class Config:
        from_attributes = True
```

#### 4. Add New Error Codes
```python
# Add to existing ErrorResponse usage
# New error codes:
# - SEAT_CLASS_UNAVAILABLE: No seats in requested class
# - INVALID_SEAT_CLASS: Invalid seat class specified
```

## Service Layer Changes

### File: `booking_system_backend/services/flight.py`

```python
from sqlalchemy.orm import Session
from models import Flight
from schemas import FlightOut


def list_flights(db: Session) -> list[FlightOut]:
    """List all available flights with seat class information."""
    flights = db.query(Flight).all()
    return [FlightOut.from_flight_model(f) for f in flights]


def get_flight_by_id(db: Session, flight_id: int) -> FlightOut | None:
    """Get a specific flight by ID."""
    flight = db.query(Flight).filter(Flight.flight_id == flight_id).first()
    if not flight:
        return None
    return FlightOut.from_flight_model(flight)
```

### File: `booking_system_backend/services/booking.py`

#### Update book_flight Function
```python
def book_flight(
    db: Session, 
    user_id: int, 
    name: str, 
    flight_id: int,
    seat_class: str = 'economy'
) -> BookingOut | ErrorResponse:
    """Book a seat on a specific flight for a user in the specified class."""
    
    # Validate seat class
    valid_classes = ['economy', 'business', 'galaxium']
    seat_class = seat_class.lower()
    if seat_class not in valid_classes:
        return ErrorResponse(
            error="Invalid seat class",
            error_code="INVALID_SEAT_CLASS",
            details=f"Seat class must be one of {valid_classes}. Received: {seat_class}"
        )
    
    # Check flight exists
    flight = db.query(Flight).filter(Flight.flight_id == flight_id).first()
    if not flight:
        return ErrorResponse(
            error="Flight not found",
            error_code="FLIGHT_NOT_FOUND",
            details=f"The specified flight_id {flight_id} does not exist in our system."
        )
    
    # Check seats available for the specific class
    seats_attr = f"{seat_class}_seats_available"
    seats_available = getattr(flight, seats_attr)
    
    if seats_available < 1:
        return ErrorResponse(
            error=f"No {seat_class} seats available",
            error_code="SEAT_CLASS_UNAVAILABLE",
            details=f"The {seat_class.capitalize()} class is fully booked on this flight. "
                   f"Please try a different class or another flight."
        )
    
    # Check user exists and name matches
    user = db.query(User).filter(User.user_id == user_id, User.name == name).first()
    if not user:
        existing_user = db.query(User).filter(User.user_id == user_id).first()
        if existing_user:
            return ErrorResponse(
                error="Name mismatch",
                error_code="NAME_MISMATCH",
                details=f"User ID {user_id} exists but the name '{name}' does not match."
            )
        else:
            return ErrorResponse(
                error="User not found",
                error_code="USER_NOT_FOUND",
                details=f"User with ID {user_id} is not registered in our system."
            )
    
    # Create booking
    setattr(flight, seats_attr, seats_available - 1)
    new_booking = Booking(
        user_id=user_id,
        flight_id=flight_id,
        seat_class=seat_class,
        status="booked",
        booking_time=datetime.utcnow().isoformat()
    )
    db.add(new_booking)
    db.commit()
    db.refresh(new_booking)
    return BookingOut.model_validate(new_booking)
```

#### Update cancel_booking Function
```python
def cancel_booking(db: Session, booking_id: int) -> BookingOut | ErrorResponse:
    """Cancel an existing booking by its booking_id."""
    booking = db.query(Booking).filter(Booking.booking_id == booking_id).first()
    if not booking:
        return ErrorResponse(
            error="Booking not found",
            error_code="BOOKING_NOT_FOUND",
            details=f"Booking with ID {booking_id} not found."
        )
    
    if booking.status == "cancelled":
        return ErrorResponse(
            error="Booking already cancelled",
            error_code="ALREADY_CANCELLED",
            details=f"Booking {booking_id} is already cancelled."
        )
    
    # Restore seat to the appropriate class
    flight = db.query(Flight).filter(Flight.flight_id == booking.flight_id).first()
    if flight:
        seats_attr = f"{booking.seat_class}_seats_available"
        current_seats = getattr(flight, seats_attr)
        setattr(flight, seats_attr, current_seats + 1)
    
    booking.status = "cancelled"
    db.commit()
    db.refresh(booking)
    return BookingOut.model_validate(booking)
```

## REST API Endpoints

### File: `booking_system_backend/server.py`

#### Update /flights Endpoint
```python
@app.get("/flights", response_model=list[FlightOut])
def get_flights():
    """Get all available flights with seat class information."""
    db = SessionLocal()
    try:
        return flight_service.list_flights(db)
    finally:
        db.close()
```

#### Update /book Endpoint
```python
@app.post("/book")
def book_flight_endpoint(request: BookingRequest):
    """Book a flight with specified seat class."""
    db = SessionLocal()
    try:
        result = booking_service.book_flight(
            db, 
            request.user_id, 
            request.name, 
            request.flight_id,
            request.seat_class  # NEW parameter
        )
        if isinstance(result, ErrorResponse):
            return {"success": False, **result.model_dump()}
        return {"success": True, "booking": result}
    finally:
        db.close()
```

#### Update /bookings/{user_id} Endpoint
No changes needed - already returns seat_class from BookingOut schema.

#### Update /cancel/{booking_id} Endpoint
No changes needed - cancel_booking already handles seat class restoration.

## MCP Tool Updates

### File: `booking_system_backend/server.py`

#### Update list_flights Tool
```python
@mcp.tool()
def list_flights() -> list[FlightOut]:
    """List all available flights with seat class information.
    
    Returns flight details including:
    - Basic info (origin, destination, times)
    - Seat availability and pricing for Economy, Business, and Galaxium classes
    """
    db = SessionLocal()
    try:
        return flight_service.list_flights(db)
    finally:
        db.close()
```

#### Update book_flight Tool
```python
@mcp.tool()
def book_flight(user_id: int, name: str, flight_id: int, seat_class: str = "economy") -> BookingOut | ErrorResponse:
    """Book a seat on a flight in the specified class.
    
    Args:
        user_id: The user's ID
        name: The user's name (must match registered name)
        flight_id: The flight to book
        seat_class: The seat class to book (economy, business, or galaxium)
    
    Returns:
        BookingOut on success, ErrorResponse on failure
    """
    db = SessionLocal()
    try:
        return booking_service.book_flight(db, user_id, name, flight_id, seat_class)
    finally:
        db.close()
```

## Testing Requirements

### Unit Tests (`booking_system_backend/tests/test_services.py`)

Add new test cases:
```python
def test_book_flight_economy_success()
def test_book_flight_business_success()
def test_book_flight_galaxium_success()
def test_book_flight_invalid_seat_class()
def test_book_flight_seat_class_unavailable()
def test_cancel_booking_restores_correct_class()
def test_list_flights_includes_all_classes()
```

### Integration Tests (`booking_system_backend/tests/test_rest.py`)

Add new test cases:
```python
def test_book_endpoint_with_seat_class()
def test_book_endpoint_invalid_seat_class()
def test_flights_endpoint_returns_class_info()
def test_bookings_endpoint_includes_seat_class()
```

## Migration Checklist

- [ ] Update `models.py` with new Flight and Booking columns
- [ ] Update `schemas.py` with new Pydantic models
- [ ] Update `services/flight.py` with FlightOut.from_flight_model
- [ ] Update `services/booking.py` with seat class logic
- [ ] Update `server.py` REST endpoints
- [ ] Update `server.py` MCP tools
- [ ] Update `seed.py` to generate seat class data
- [ ] Write migration script for existing data
- [ ] Update tests
- [ ] Test backward compatibility

## Backward Compatibility Notes

1. **BookingRequest**: `seat_class` defaults to 'economy' if not provided
2. **FlightOut**: Includes deprecated `price` and `seats_available` fields
3. **Existing bookings**: Migration sets `seat_class` to 'economy'
4. **API responses**: Old clients can ignore new fields

## Error Handling

New error scenarios:
1. Invalid seat class → `INVALID_SEAT_CLASS`
2. No seats in requested class → `SEAT_CLASS_UNAVAILABLE`
3. All existing errors remain unchanged

## Performance Considerations

- No additional database queries required
- All seat class data retrieved in single query
- Indexes on flight_id remain sufficient
- Consider adding index on `seat_class` in bookings table for analytics